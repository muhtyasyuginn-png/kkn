
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import Sidebar from './components/Sidebar';
import JournalForm from './components/JournalForm';
import MemberModal from './components/MemberModal';
import { JournalEntry, ReportType, ReportStatus, Member, BrandingConfig } from './types';
import { supabase } from './services/supabaseClient';
import { downloadJournalPDF } from './services/pdfService';

// Fungsi helper untuk menyimpan data ke localStorage dengan aman
const safeSetItem = (key: string, value: any) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    console.warn(`LocalStorage Quota Exceeded for key: ${key}. Skipping cache.`);
  }
};

// Fungsi helper untuk kompresi gambar branding
const compressBrandingImage = (base64Str: string, maxWidth: number, quality: number): Promise<string> => {
  return new Promise((resolve) => {
    const img = new Image();
    img.src = base64Str;
    img.onload = () => {
      const canvas = document.createElement('canvas');
      let width = img.width;
      let height = img.height;
      if (width > maxWidth) {
        height *= maxWidth / width;
        width = maxWidth;
      }
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
      }
      resolve(canvas.toDataURL('image/webp', quality));
    };
    img.onerror = () => resolve(base64Str);
  });
};

const parseError = (err: any): string => {
  if (!err) return "Kesalahan tidak diketahui.";
  if (typeof err === 'string') return err;
  if (err.message) {
    if (err.message.includes('timeout')) return "Gagal sinkronisasi: Koneksi tidak stabil.";
    if (err.message.includes('quota')) return "Penyimpanan lokal penuh. Data tetap tersimpan di cloud.";
    return err.message;
  }
  return String(err);
};

const Toast: React.FC<{ message: string; type: 'success' | 'error'; onClose: () => void }> = ({ message, type, onClose }) => {
  useEffect(() => {
    const timer = setTimeout(onClose, 8000);
    return () => clearTimeout(timer);
  }, [onClose]);

  return (
    <div className={`fixed bottom-10 left-1/2 -translate-x-1/2 z-[1000] flex items-center gap-4 px-8 py-5 rounded-[2rem] shadow-2xl animate-in slide-in-from-bottom-10 duration-500 max-w-[90vw] border-2 ${
      type === 'success' ? 'bg-slate-900 border-emerald-500/30 text-white' : 'bg-red-600 border-white/20 text-white'
    }`}>
      <div className="flex-1">
        <p className="text-[10px] font-black uppercase tracking-[0.2em] mb-1 opacity-70">{type === 'success' ? 'Berhasil' : 'System Error'}</p>
        <p className="text-xs font-bold leading-relaxed">{message}</p>
      </div>
      <button onClick={onClose} className="p-2 hover:bg-white/10 rounded-full transition-colors">
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M6 18L18 6M6 6l12 12" /></svg>
      </button>
    </div>
  );
};

const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'dashboard' | 'individual' | 'group' | 'village-profile' | 'group-profile' | 'dpl' | 'profile' | 'branding'>('dashboard');
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [villageInfo, setVillageInfo] = useState<any>(() => {
    const saved = localStorage.getItem('kkn_village_info');
    return saved ? JSON.parse(saved) : { name: '', district: '', head: '', vision: '' };
  });
  const [dplInfo, setDplInfo] = useState<any>(() => {
    const saved = localStorage.getItem('kkn_dpl_info');
    return saved ? JSON.parse(saved) : { name: '', nuptk: '', prodi: '' };
  });
  const [branding, setBranding] = useState<BrandingConfig>(() => {
    const saved = localStorage.getItem('kkn_branding_config_meta');
    const meta = saved ? JSON.parse(saved) : {
      siteName: 'PORTAL JURNAL KKN',
      campusName: 'UNIVERSITAS KOMPUTAMA CILACAP',
      groupInfo: 'Kelompok 7 Sidamukti',
      primaryColor: '#2563eb'
    };
    return { ...meta, logo: null, favicon: null, background: null };
  });

  const [isLoading, setIsLoading] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isActionLoading, setIsActionLoading] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  
  const [isJournalFormOpen, setIsJournalFormOpen] = useState(false);
  const [selectedEntryForEdit, setSelectedEntryForEdit] = useState<JournalEntry | null>(null);
  const [isMemberModalOpen, setIsMemberModalOpen] = useState(false);
  const [selectedEntryForValidation, setSelectedEntryForValidation] = useState<JournalEntry | null>(null);
  const [validationNote, setValidationNote] = useState('');
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const [isDplAuthenticated, setIsDplAuthenticated] = useState(false);
  const [showDplLogin, setShowDplLogin] = useState(false);
  const [intendedTab, setIntendedTab] = useState<any>(null);
  const [dplPassword, setDplPassword] = useState('');

  const [dplFilterStatus, setDplFilterStatus] = useState<string>('ALL');

  useEffect(() => {
    document.title = branding.siteName || 'Portal Jurnal KKN';
    let link = document.querySelector("link[rel~='icon']") as HTMLLinkElement;
    if (!link) {
      link = document.createElement('link');
      link.rel = 'icon';
      document.getElementsByTagName('head')[0].appendChild(link);
    }
    if (branding.favicon) {
      link.href = branding.favicon;
    } else if (branding.logo) {
      link.href = branding.logo;
    }
  }, [branding.favicon, branding.logo, branding.siteName]);

  const showToast = useCallback((msg: any, type: 'success' | 'error') => {
    setToast({ message: parseError(msg), type });
  }, []);

  const fetchData = useCallback(async (isInitial = false) => {
    const hasMetadata = branding.siteName && members.length > 0;
    
    if (isInitial && !hasMetadata) setIsLoading(true);
    else setIsSyncing(true);

    try {
      const [membersRes, profilesRes, settingsRes] = await Promise.all([
        supabase.from('members').select('*').order('name', { ascending: true }),
        supabase.from('profiles').select('*'),
        supabase.from('settings').select('*').eq('key', 'branding').single()
      ]);

      if (!membersRes.error) {
        setMembers(membersRes.data || []);
        safeSetItem('kkn_members_list', membersRes.data || []);
      }
      
      if (!profilesRes.error && profilesRes.data) {
        const vProf = profilesRes.data.find(p => p.type === 'village');
        const dProf = profilesRes.data.find(p => p.type === 'dpl');
        if (vProf) {
          setVillageInfo(vProf.data);
          safeSetItem('kkn_village_info', vProf.data);
        }
        if (dProf) {
          setDplInfo(dProf.data);
          safeSetItem('kkn_dpl_info', dProf.data);
        }
      }
      
      if (!settingsRes.error && settingsRes.data) {
        const fullBranding = settingsRes.data.value;
        setBranding(fullBranding);
        // Penting: Hanya simpan metadata ke localStorage untuk menghemat kuota
        const { logo, favicon, background, ...meta } = fullBranding;
        safeSetItem('kkn_branding_config_meta', meta);
      }

      if (isInitial) setIsLoading(false);

      const journalsRes = await supabase.from('journals').select('*').order('created_at', { ascending: false });
      if (!journalsRes.error) setEntries(journalsRes.data || []);

    } catch (err) {
      console.error("Fetch Error:", err);
    } finally {
      setIsLoading(false);
      setIsSyncing(false);
    }
  }, [members.length, branding.siteName]);

  useEffect(() => { 
    fetchData(true); 
  }, [fetchData]);

  const handleTabChange = (tab: any) => {
    if (tab === 'dpl' && !isDplAuthenticated) {
      setIntendedTab(tab);
      setShowDplLogin(true);
    } else {
      setActiveTab(tab);
    }
  };

  const handleDplLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (dplPassword === 'muhtyas123') {
      setIsDplAuthenticated(true);
      setShowDplLogin(false);
      if (intendedTab) setActiveTab(intendedTab);
      setDplPassword('');
      showToast("Akses DPL Berhasil!", "success");
    } else {
      showToast("Password Salah!", "error");
    }
  };

  const handleProfileUpdate = async (type: 'village' | 'dpl', data: any) => {
    setIsActionLoading(true);
    try {
      const { error } = await supabase
        .from('profiles')
        .upsert({ type, data }, { onConflict: 'type' });
      
      if (error) throw error;
      if (type === 'village') {
        setVillageInfo(data);
        safeSetItem('kkn_village_info', data);
      }
      if (type === 'dpl') {
        setDplInfo(data);
        safeSetItem('kkn_dpl_info', data);
      }
      showToast(`Profil ${type === 'village' ? 'Desa' : 'DPL'} diperbarui!`, "success");
    } catch (err) {
      showToast(err, "error");
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleBrandingUpdate = async (newBranding: BrandingConfig) => {
    setIsActionLoading(true);
    try {
      const { error } = await supabase
        .from('settings')
        .upsert({ key: 'branding', value: newBranding }, { onConflict: 'key' });
      
      if (error) throw error;
      setBranding(newBranding);
      
      // Simpan hanya metadata untuk menghindari QuotaExceededError
      const { logo, favicon, background, ...meta } = newBranding;
      safeSetItem('kkn_branding_config_meta', meta);
      
      showToast("Branding berhasil disimpan!", "success");
    } catch (err) {
      showToast(err, "error");
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>, target: 'logo' | 'background' | 'favicon') => {
    const file = e.target.files?.[0];
    if (file) {
      setIsActionLoading(true);
      const reader = new FileReader();
      reader.onloadend = async () => {
        const base64 = reader.result as string;
        let compressed = base64;
        if (target === 'favicon') compressed = await compressBrandingImage(base64, 64, 0.4);
        else if (target === 'logo') compressed = await compressBrandingImage(base64, 200, 0.5);
        else if (target === 'background') compressed = await compressBrandingImage(base64, 1200, 0.5);
        setBranding(prev => ({ ...prev, [target]: compressed }));
        setIsActionLoading(false);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleJournalSubmit = async (formData: any) => {
    setIsActionLoading(true);
    try {
      if (selectedEntryForEdit) {
        const { error } = await supabase
          .from('journals')
          .update({ ...formData, status: ReportStatus.SUBMITTED, dpl_notes: null })
          .eq('id', selectedEntryForEdit.id);
        if (error) throw error;
        showToast("Revisi laporan berhasil dikirim!", "success");
      } else {
        const { error } = await supabase.from('journals').insert([{ 
          ...formData, 
          status: ReportStatus.SUBMITTED,
          type: formData.type,
          group_id: '00000000-0000-0000-0000-000000000007'
        }]);
        if (error) throw error;
        showToast("Laporan baru terkirim!", "success");
      }
      const journalsRes = await supabase.from('journals').select('*').order('created_at', { ascending: false });
      if (!journalsRes.error) setEntries(journalsRes.data || []);
      setIsJournalFormOpen(false);
      setSelectedEntryForEdit(null);
    } catch (err) { showToast(err, "error"); } finally { setIsActionLoading(false); }
  };

  const handleJournalDelete = async (id: string) => {
    setIsActionLoading(true);
    try {
      const { error } = await supabase.from('journals').delete().eq('id', id);
      if (error) throw error;
      showToast("Laporan berhasil dihapus.", "success");
      setEntries(prev => prev.filter(e => e.id !== id));
    } catch (err) { showToast(err, "error"); } finally { setIsActionLoading(false); setDeleteId(null); }
  };

  const handleValidation = async (status: ReportStatus) => {
    if (!selectedEntryForValidation) return;
    if (status === ReportStatus.REVISION && !validationNote.trim()) {
      showToast("Catatan revisi wajib diisi.", "error");
      return;
    }
    setIsActionLoading(true);
    try {
      const { error } = await supabase.from('journals').update({ status, dpl_notes: validationNote.trim() || null }).eq('id', selectedEntryForValidation.id);
      if (error) throw error;
      setEntries(prev => prev.map(e => e.id === selectedEntryForValidation.id ? { ...e, status, dpl_notes: validationNote.trim() || null } : e));
      setSelectedEntryForValidation(null);
      setValidationNote('');
      showToast(status === ReportStatus.VALIDATED ? "Laporan tervalidasi!" : "Laporan direvisi.", "success");
    } catch (err) { showToast(err, "error"); } finally { setIsActionLoading(false); }
  };

  const filteredDplEntries = useMemo(() => entries.filter(e => dplFilterStatus === 'ALL' || e.status === dplFilterStatus), [entries, dplFilterStatus]);
  const mainBgStyle = branding.background ? { backgroundImage: `url(${branding.background})`, backgroundSize: 'cover', backgroundAttachment: 'fixed' } : {};

  return (
    <div className="flex min-h-screen bg-[#F8FAFC]" style={mainBgStyle}>
      <Sidebar activeTab={activeTab} setActiveTab={handleTabChange} userRole="student" branding={branding} />
      <main className={`flex-1 p-6 md:p-14 overflow-y-auto relative ${branding.background ? 'bg-white/75 backdrop-blur-2xl' : ''}`}>
        {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
        {(isSyncing || isActionLoading) && (
          <div className="fixed top-0 left-0 right-0 h-1 bg-blue-100/50 z-[1000]">
            <div className="h-full bg-blue-600/50 animate-[sync_2s_infinite]"></div>
          </div>
        )}

        <header className="mb-12 flex justify-between items-start">
          <div>
            <h2 className="text-4xl font-black text-slate-900 tracking-tighter uppercase mb-2">{activeTab.replace('-', ' ')}</h2>
            <div className="flex items-center gap-3">
              <span className={`px-3 py-1 rounded-lg text-[9px] font-black uppercase tracking-widest ${isSyncing ? 'bg-blue-100 text-blue-600' : 'bg-emerald-600 text-white'}`}>{isSyncing ? 'Syncing...' : 'Connected'}</span>
              <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">{branding.campusName}</span>
            </div>
          </div>
          <button onClick={() => fetchData()} className="p-3 hover:bg-slate-100 rounded-2xl transition-all text-slate-400 active:scale-90">
             <svg className={`w-5 h-5 ${isSyncing ? 'animate-spin' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357-2H15" /></svg>
          </button>
        </header>

        {isLoading ? (
          <div className="py-20 flex flex-col items-center justify-center">
            <div className="w-12 h-12 border-4 border-slate-100 border-t-blue-600 rounded-full animate-spin mb-4"></div>
            <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Menghubungkan Database...</p>
          </div>
        ) : (
          <div className="animate-in fade-in duration-700">
            {activeTab === 'dashboard' && (
              <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                <div className="bg-white p-8 rounded-[2.5rem] border border-slate-100 shadow-sm">
                   <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Total Laporan</p>
                   <p className="text-5xl font-black text-slate-900">{entries.length}</p>
                </div>
                <div className="bg-white p-8 rounded-[2.5rem] border border-slate-100 shadow-sm">
                   <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Total Anggota</p>
                   <p className="text-5xl font-black text-slate-900">{members.length}</p>
                </div>
                <div className="md:col-span-2 bg-gradient-to-br from-slate-900 to-slate-800 p-10 rounded-[3rem] text-white flex flex-col justify-center shadow-2xl shadow-slate-200">
                  <h4 className="text-2xl font-black tracking-tighter uppercase mb-2">Desa {villageInfo.name || 'Sidamukti'}</h4>
                  <p className="text-emerald-400 text-[10px] font-bold uppercase tracking-widest mb-4">Kecamatan {villageInfo.district || 'Patimuan'}</p>
                  <p className="text-white/60 text-[10px] font-bold uppercase tracking-widest italic">DPL: {dplInfo.name || 'Belum Diatur'}</p>
                </div>
              </div>
            )}

            {(activeTab === 'individual' || activeTab === 'group') && (
              <div className="space-y-8">
                <div className="flex justify-end">
                   <button onClick={() => { setSelectedEntryForEdit(null); setIsJournalFormOpen(true); }} className="bg-blue-600 text-white px-10 py-5 rounded-[2rem] font-black text-[11px] uppercase tracking-widest hover:bg-blue-700 shadow-2xl active:scale-95 flex items-center gap-3">
                     <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M12 4v16m8-8H4" /></svg>
                     Posting Jurnal Baru
                   </button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                  {entries.filter(e => e.type === (activeTab === 'individual' ? ReportType.INDIVIDUAL : ReportType.GROUP)).map(entry => (
                    <div key={entry.id} className="bg-white rounded-[3rem] border border-slate-100 overflow-hidden shadow-sm flex flex-col hover:border-blue-200 transition-all group">
                      <div className="h-48 bg-slate-50 relative overflow-hidden">
                        {entry.images?.[0] && <img src={entry.images[0]} className="w-full h-full object-cover group-hover:scale-105 transition-all duration-700" alt="Dokumentasi" />}
                        <div className="absolute top-6 left-6 bg-white/90 backdrop-blur px-4 py-2 rounded-xl text-[9px] font-black uppercase tracking-widest border border-slate-100">{entry.date}</div>
                        <div className={`absolute top-6 right-6 px-3 py-2 rounded-xl text-[8px] font-black uppercase tracking-widest shadow-lg ${entry.status === ReportStatus.VALIDATED ? 'bg-emerald-600 text-white' : entry.status === ReportStatus.REVISION ? 'bg-rose-600 text-white animate-pulse' : 'bg-blue-600 text-white'}`}>{entry.status}</div>
                        <div className="absolute bottom-6 right-6 flex gap-2">
                          {entry.status === ReportStatus.REVISION && (
                            <button onClick={() => { setSelectedEntryForEdit(entry); setIsJournalFormOpen(true); }} className="bg-rose-600 text-white p-3.5 rounded-2xl shadow-xl hover:bg-rose-700 transition-all flex items-center gap-2">
                              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>
                              <span className="text-[9px] font-black uppercase tracking-widest">Revisi</span>
                            </button>
                          )}
                          <button onClick={(e) => { e.stopPropagation(); downloadJournalPDF(entry, branding, dplInfo.name); }} className="bg-white p-3.5 rounded-2xl shadow-xl opacity-0 group-hover:opacity-100 transition-all hover:bg-slate-900 hover:text-white"><svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg></button>
                          <button onClick={(e) => { e.stopPropagation(); setDeleteId(entry.id); }} className="bg-rose-100 text-rose-600 p-3.5 rounded-2xl shadow-xl opacity-0 group-hover:opacity-100 transition-all hover:bg-rose-600 hover:text-white"><svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg></button>
                        </div>
                      </div>
                      <div className="p-10 flex-1">
                         <div className="text-[10px] font-black text-blue-600 uppercase tracking-widest mb-2">{entry.bidang || 'Pemberdayaan'}</div>
                         <h5 className="font-black text-slate-900 mb-3 uppercase text-sm leading-snug line-clamp-2">{entry.title}</h5>
                         {entry.dpl_notes && <div className="mt-4 p-4 bg-rose-50 rounded-2xl border border-rose-100"><p className="text-[8px] font-black text-rose-500 uppercase mb-1">Catatan DPL:</p><p className="text-[10px] text-rose-700 italic font-bold">"{entry.dpl_notes}"</p></div>}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeTab === 'village-profile' && (
              <div className="max-w-4xl space-y-10">
                <div className="bg-white p-12 rounded-[3rem] border border-slate-100 shadow-xl space-y-10">
                  <div className="flex items-center gap-6">
                    <div className="w-20 h-20 bg-emerald-600 rounded-[2rem] flex items-center justify-center text-white shadow-2xl"><svg className="w-10 h-10" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" /></svg></div>
                    <div><h4 className="text-2xl font-black text-slate-900 uppercase tracking-tighter">Profil Lokasi KKN</h4><p className="text-[10px] font-black text-emerald-600 uppercase tracking-widest">Informasi Geografis Desa</p></div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                    <input className="w-full px-6 py-4 rounded-2xl bg-slate-50 border border-slate-100 font-bold" value={villageInfo.name} onChange={e => setVillageInfo({...villageInfo, name: e.target.value})} placeholder="Nama Desa" />
                    <input className="w-full px-6 py-4 rounded-2xl bg-slate-50 border border-slate-100 font-bold" value={villageInfo.district} onChange={e => setVillageInfo({...villageInfo, district: e.target.value})} placeholder="Kecamatan" />
                  </div>
                  <textarea rows={6} className="w-full px-6 py-6 rounded-3xl bg-slate-50 border border-slate-100 font-medium" value={villageInfo.vision} onChange={e => setVillageInfo({...villageInfo, vision: e.target.value})} placeholder="Visi & Misi Desa..." />
                  <div className="flex justify-end"><button onClick={() => handleProfileUpdate('village', villageInfo)} className="bg-emerald-600 text-white px-12 py-6 rounded-[2rem] font-black text-[11px] uppercase tracking-widest shadow-2xl active:scale-95 transition-all">Simpan Profil Desa</button></div>
                </div>
              </div>
            )}

            {activeTab === 'group-profile' && (
              <div className="space-y-12">
                <div className="flex justify-between items-end">
                  <div><h4 className="text-3xl font-black text-slate-900 uppercase tracking-tighter">Anggota Kelompok</h4><p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mt-1">{members.length} Mahasiswa Terdaftar</p></div>
                  <button onClick={() => setIsMemberModalOpen(true)} className="bg-slate-900 text-white px-10 py-5 rounded-[2rem] font-black text-[11px] uppercase tracking-widest shadow-2xl active:scale-95 transition-all flex items-center gap-3"><svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M12 4v16m8-8H4" /></svg>Tambah Anggota</button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                  {members.map(m => (
                    <div key={m.id} className="bg-white p-8 rounded-[2.5rem] border border-slate-100 shadow-sm relative overflow-hidden group">
                      <div className="relative z-10"><p className="text-[9px] font-black text-blue-600 bg-blue-50 inline-block px-3 py-1 rounded-full uppercase mb-4">{m.role}</p><h5 className="text-lg font-black text-slate-900 uppercase mb-1">{m.name}</h5><p className="text-[11px] font-bold text-slate-400">NIM: {m.nim}</p></div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeTab === 'dpl' && (
              <div className="space-y-12">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                   <div className="bg-white p-10 rounded-[3rem] border border-slate-100 shadow-sm"><p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Butuh Review</p><p className="text-6xl font-black text-blue-600">{entries.filter(e => e.status === ReportStatus.SUBMITTED).length}</p></div>
                   <div className="bg-white p-10 rounded-[3rem] border border-slate-100 shadow-sm"><p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Valid</p><p className="text-6xl font-black text-emerald-600">{entries.filter(e => e.status === ReportStatus.VALIDATED).length}</p></div>
                </div>
                <div className="bg-white p-12 rounded-[4rem] border border-slate-100 shadow-xl">
                  <div className="flex items-center justify-between mb-10"><h4 className="text-2xl font-black text-slate-900 uppercase tracking-tighter">Validasi Jurnal</h4><select className="px-5 py-3 rounded-2xl bg-slate-50 border border-slate-100 text-[10px] font-black uppercase" value={dplFilterStatus} onChange={e => setDplFilterStatus(e.target.value)}><option value="ALL">Semua</option><option value={ReportStatus.SUBMITTED}>Menunggu</option><option value={ReportStatus.VALIDATED}>Valid</option><option value={ReportStatus.REVISION}>Revisi</option></select></div>
                  <div className="space-y-4">
                    {filteredDplEntries.map(entry => (
                      <div key={entry.id} onClick={() => setSelectedEntryForValidation(entry)} className="flex items-center justify-between p-7 rounded-[2.5rem] border border-slate-100 hover:bg-slate-50 transition-all cursor-pointer">
                        <div className="flex items-center gap-6"><div className="w-14 h-14 bg-blue-600 rounded-3xl flex items-center justify-center font-black text-white">{entry.type === ReportType.GROUP ? 'K' : 'I'}</div><div><h5 className="font-black text-slate-800 uppercase text-[14px] leading-tight">{entry.title}</h5><p className="text-[10px] font-bold text-slate-400 uppercase mt-1">{entry.author_name} • {entry.date}</p></div></div>
                        <span className={`px-5 py-2.5 rounded-2xl text-[9px] font-black uppercase ${entry.status === ReportStatus.VALIDATED ? 'bg-emerald-50 text-emerald-600' : 'bg-blue-50 text-blue-600'}`}>{entry.status}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'profile' && (
              <div className="max-w-4xl space-y-10">
                <div className="bg-white p-12 rounded-[3rem] border border-slate-100 shadow-xl space-y-10">
                  <div className="flex items-center gap-6">
                    <div className="w-20 h-20 bg-slate-900 rounded-[2rem] flex items-center justify-center text-white shadow-2xl"><svg className="w-10 h-10" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M10 6H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V8a2 2 0 00-2-2h-5m-4 0V5a2 2 0 012-2h2a2 2 0 012 2v1m-4 0h4" /></svg></div>
                    <div><h4 className="text-2xl font-black text-slate-900 uppercase tracking-tighter">Profil DPL</h4><p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Identitas Akademik DPL</p></div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                    <input className="w-full px-6 py-4 rounded-2xl bg-slate-50 border border-slate-100 font-bold" value={dplInfo.name} onChange={e => setDplInfo({...dplInfo, name: e.target.value})} placeholder="Nama DPL" />
                    <input className="w-full px-6 py-4 rounded-2xl bg-slate-50 border border-slate-100 font-bold" value={dplInfo.nuptk} onChange={e => setDplInfo({...dplInfo, nuptk: e.target.value})} placeholder="NUPTK/NIDN" />
                  </div>
                  <div className="flex justify-end"><button onClick={() => handleProfileUpdate('dpl', dplInfo)} className="bg-slate-900 text-white px-12 py-6 rounded-[2rem] font-black text-[11px] uppercase tracking-widest shadow-2xl active:scale-95 transition-all">Update Profil DPL</button></div>
                </div>
              </div>
            )}

            {activeTab === 'branding' && (
              <div className="max-w-4xl space-y-8 pb-20">
                <div className="bg-white p-12 rounded-[3rem] border border-slate-100 shadow-xl grid grid-cols-1 md:grid-cols-2 gap-12">
                   <div className="space-y-6">
                      <h4 className="text-2xl font-black text-slate-900 uppercase tracking-tighter">Identitas Portal</h4>
                      <div className="space-y-1"><label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1">Nama Situs / Portal</label><input className="w-full px-6 py-4 rounded-2xl bg-slate-50 border border-slate-100 font-bold" value={branding.siteName} onChange={e => setBranding({...branding, siteName: e.target.value})} placeholder="Nama Situs" /></div>
                      <div className="space-y-1"><label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1">Nama Institusi / Kampus</label><input className="w-full px-6 py-4 rounded-2xl bg-slate-50 border border-slate-100 font-bold" value={branding.campusName} onChange={e => setBranding({...branding, campusName: e.target.value})} placeholder="Nama Kampus" /></div>
                      <div className="space-y-1"><label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1">Informasi Kelompok</label><input className="w-full px-6 py-4 rounded-2xl bg-slate-50 border border-slate-100 font-bold" value={branding.groupInfo} onChange={e => setBranding({...branding, groupInfo: e.target.value})} placeholder="Kelompok 7" /></div>
                   </div>
                   <div className="space-y-6">
                      <h4 className="text-2xl font-black text-slate-900 uppercase tracking-tighter">Media & Logo</h4>
                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                           <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest block ml-1 text-center">Favicon (Ikon Tab)</label>
                           <div className="w-full h-24 bg-slate-50 rounded-2xl border border-slate-100 flex items-center justify-center relative group">
                              {branding.favicon ? <img src={branding.favicon} className="w-8 h-8 object-contain" /> : <svg className="w-8 h-8 text-slate-200" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>}
                              <label className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 flex items-center justify-center cursor-pointer text-white font-black text-[8px] uppercase transition-all">Ganti<input type="file" className="hidden" accept="image/*" onChange={e => handleFileUpload(e, 'favicon')} /></label>
                           </div>
                        </div>
                        <div className="space-y-2">
                           <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest block ml-1 text-center">Logo Portal</label>
                           <div className="w-full h-24 bg-slate-50 rounded-2xl border border-slate-100 flex items-center justify-center relative group">
                              {branding.logo ? <img src={branding.logo} className="w-16 h-16 object-contain" /> : <div className="text-slate-200 font-black text-xl">7</div>}
                              <label className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 flex items-center justify-center cursor-pointer text-white font-black text-[8px] uppercase transition-all">Ganti<input type="file" className="hidden" accept="image/*" onChange={e => handleFileUpload(e, 'logo')} /></label>
                           </div>
                        </div>
                      </div>
                      <div className="space-y-2">
                        <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest block ml-1">Gambar Background Halaman</label>
                        <div className="w-full h-32 bg-slate-100 rounded-3xl relative group border border-slate-200 overflow-hidden">
                          {branding.background ? <img src={branding.background} className="w-full h-full object-cover" /> : <div className="flex h-full items-center justify-center text-slate-300 font-bold text-xs uppercase">No Background</div>}
                          <label className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 flex items-center justify-center cursor-pointer text-white font-black text-[10px] uppercase transition-all">Upload BG<input type="file" className="hidden" accept="image/*" onChange={e => handleFileUpload(e, 'background')} /></label>
                        </div>
                        <button type="button" onClick={() => setBranding({...branding, background: null})} className="text-[8px] font-black text-rose-500 uppercase tracking-widest mt-1">Hapus Background</button>
                      </div>
                   </div>
                </div>
                <div className="flex justify-end gap-4">
                  <button onClick={() => fetchData()} className="px-8 py-5 rounded-2xl font-black text-[11px] uppercase tracking-widest text-slate-400">Reset</button>
                  <button onClick={() => handleBrandingUpdate(branding)} className="bg-blue-600 text-white px-12 py-5 rounded-[2rem] font-black text-[11px] uppercase tracking-widest shadow-2xl active:scale-95 transition-all">Simpan Branding</button>
                </div>
              </div>
            )}
          </div>
        )}

        {showDplLogin && (
          <div className="fixed inset-0 bg-slate-900/95 backdrop-blur-3xl z-[2000] flex items-center justify-center p-4">
            <div className="bg-white rounded-[3rem] w-full max-md p-12 text-center border border-slate-100 animate-in zoom-in duration-300">
               <h3 className="text-3xl font-black text-slate-900 uppercase tracking-tighter mb-8">Security Access</h3>
               <form onSubmit={handleDplLogin} className="space-y-6"><input required autoFocus type="password" className="w-full px-8 py-6 rounded-[2rem] bg-slate-50 border border-slate-100 font-black text-center text-2xl tracking-[0.4em]" placeholder="••••••••" value={dplPassword} onChange={e => setDplPassword(e.target.value)} /><button type="submit" className="w-full bg-slate-900 text-white font-black py-7 rounded-[2rem] text-[12px] uppercase shadow-2xl active:scale-95">Verifikasi</button><button type="button" onClick={() => setShowDplLogin(false)} className="text-slate-400 font-black uppercase text-[10px]">Batal</button></form>
            </div>
          </div>
        )}

        {selectedEntryForValidation && (
          <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-md z-[1500] flex items-center justify-center p-4">
            <div className="bg-white rounded-[4rem] w-full max-w-5xl max-h-[90vh] overflow-hidden shadow-2xl flex flex-col animate-in zoom-in duration-300">
               <div className="p-10 border-b flex justify-between items-center bg-slate-50/50"><h3 className="text-2xl font-black text-slate-900 uppercase tracking-tighter">Review Jurnal</h3><button onClick={() => setSelectedEntryForValidation(null)} className="p-4 hover:bg-white rounded-3xl transition-all"><svg className="w-6 h-6 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M6 18L18 6M6 6l12 12" /></svg></button></div>
               <div className="flex-1 overflow-y-auto p-12 grid grid-cols-1 md:grid-cols-2 gap-16"><div className="space-y-8"><div className="p-8 bg-slate-50 rounded-[2.5rem] border border-slate-200"><label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-4">Isi Laporan</label><h5 className="font-black text-slate-900 text-lg uppercase mb-4">{selectedEntryForValidation.title}</h5><p className="text-slate-600 text-sm italic">"{selectedEntryForValidation.content}"</p></div>{selectedEntryForValidation.images?.[0] && <img src={selectedEntryForValidation.images[0]} className="w-full rounded-[2.5rem] shadow-2xl" />}</div><div className="bg-rose-50/70 p-10 rounded-[3rem] border border-rose-100 space-y-6 flex flex-col"><textarea rows={8} className="w-full p-8 rounded-[2rem] bg-white border border-rose-100 text-slate-700 text-sm outline-none" placeholder="Feedback revisi..." value={validationNote} onChange={e => setValidationNote(e.target.value)} /><div className="flex flex-col gap-4"><button onClick={() => handleValidation(ReportStatus.VALIDATED)} className="bg-emerald-600 text-white font-black py-7 rounded-[2rem] text-[12px] uppercase active:scale-95 transition-all">Setujui</button><button onClick={() => handleValidation(ReportStatus.REVISION)} disabled={!validationNote.trim()} className="bg-rose-600 text-white font-black py-7 rounded-[2rem] text-[12px] uppercase active:scale-95 transition-all disabled:opacity-30">Tolak (Revisi)</button></div></div></div>
            </div>
          </div>
        )}

        {deleteId && (
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[2500] flex items-center justify-center p-4">
            <div className="bg-white rounded-[2.5rem] w-full max-sm p-10 text-center animate-in zoom-in duration-300 shadow-2xl"><div className="w-20 h-20 bg-rose-50 rounded-full flex items-center justify-center text-rose-600 mx-auto mb-6"><svg className="w-10 h-10" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg></div><h3 className="text-xl font-black text-slate-900 uppercase tracking-tighter mb-2">Hapus Jurnal?</h3><p className="text-slate-500 text-xs font-bold leading-relaxed mb-8 italic">"Tindakan ini bersifat permanen."</p><div className="flex flex-col gap-3"><button onClick={() => handleJournalDelete(deleteId)} className="w-full bg-rose-600 text-white font-black py-4 rounded-2xl text-[11px] uppercase tracking-widest shadow-xl active:scale-95 transition-all">Hapus Permanen</button><button onClick={() => setDeleteId(null)} className="w-full text-slate-400 font-black py-3 text-[10px] uppercase transition-colors">Batalkan</button></div></div>
          </div>
        )}
      </main>

      {isJournalFormOpen && <JournalForm type={activeTab === 'group' ? ReportType.GROUP : ReportType.INDIVIDUAL} members={members} initialData={selectedEntryForEdit} onClose={() => { setIsJournalFormOpen(false); setSelectedEntryForEdit(null); }} onSubmit={handleJournalSubmit} />}
      {isMemberModalOpen && <MemberModal onClose={() => setIsMemberModalOpen(false)} onSubmit={(data) => { setIsActionLoading(true); supabase.from('members').insert([{ ...data, group_id: '00000000-0000-0000-0000-000000000007' }]).then(() => { fetchData(); setIsMemberModalOpen(false); setIsActionLoading(false); showToast("Mahasiswa berhasil didaftarkan!", "success"); }); }} />}
      
      <style>{`
        @keyframes sync { 0% { transform: translateX(-100%); } 100% { transform: translateX(400%); } }
        .scrollbar-hide::-webkit-scrollbar { display: none; }
        .scrollbar-hide { -ms-overflow-style: none; scrollbar-width: none; }
      `}</style>
    </div>
  );
};

export default App;
