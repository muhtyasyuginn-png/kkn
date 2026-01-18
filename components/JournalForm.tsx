
import React, { useState, useEffect, useRef } from 'react';
import { ReportType, JournalEntry, Member } from '../types';
import { refineJournalContent } from '../services/geminiService';

interface JournalFormProps {
  type: ReportType;
  members: Member[];
  initialData?: JournalEntry | null;
  onSubmit: (entry: any) => void;
  onClose: () => void;
}

const compressImage = (base64Str: string): Promise<string> => {
  return new Promise((resolve) => {
    const img = new Image();
    img.src = base64Str;
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const MAX_WIDTH = 900;
      let width = img.width;
      let height = img.height;

      if (width > MAX_WIDTH) {
        height *= MAX_WIDTH / width;
        width = MAX_WIDTH;
      }
      
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
      }
      
      const compressedBase64 = canvas.toDataURL('image/webp', 0.5);
      if (compressedBase64.startsWith('data:image/webp')) {
        resolve(compressedBase64);
      } else {
        resolve(canvas.toDataURL('image/jpeg', 0.6));
      }
    };
    img.onerror = () => resolve(base64Str);
  });
};

const JournalForm: React.FC<JournalFormProps> = ({ type, members, initialData, onSubmit, onClose }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [presentMembers, setPresentMembers] = useState<string[]>([]);
  
  const [formData, setFormData] = useState({
    title: '',
    date: new Date().toISOString().split('T')[0],
    bidang: 'Pemberdayaan Masyarakat',
    start_time: '08:00',
    end_time: '17:00',
    duration: '9 jam',
    content: '',
    images: [] as string[],
    author_name: '',
    author_nim: '',
    ai_reflection: '',
    signature: ''
  });
  
  const [isRefining, setIsRefining] = useState(false);
  const [isProcessingImage, setIsProcessingImage] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (initialData) {
      // Hilangkan prefix kehadiran jika ada (untuk kelompok)
      let cleanContent = initialData.content;
      if (initialData.type === ReportType.GROUP && cleanContent.includes('DESKRIPSI:\n')) {
        const parts = cleanContent.split('DESKRIPSI:\n');
        cleanContent = parts[1];
        const presenceStr = parts[0].replace('KEHADIRAN: ', '').trim();
        setPresentMembers(presenceStr.split(', ').filter(Boolean));
      }

      setFormData({
        title: initialData.title.replace('[INDIVIDU] ', '').split(' - ').slice(1).join(' - ') || initialData.title,
        date: initialData.date,
        bidang: initialData.bidang || 'Pemberdayaan Masyarakat',
        start_time: initialData.start_time || '08:00',
        end_time: initialData.end_time || '17:00',
        duration: initialData.duration || '0 jam',
        content: cleanContent,
        images: initialData.images || [],
        author_name: initialData.author_name || '',
        author_nim: initialData.author_nim || '',
        ai_reflection: initialData.ai_reflection || '',
        signature: initialData.signature || ''
      });

      // Load Signature to Canvas
      if (initialData.signature) {
        const img = new Image();
        img.src = initialData.signature;
        img.onload = () => {
          const canvas = canvasRef.current;
          const ctx = canvas?.getContext('2d');
          if (ctx) ctx.drawImage(img, 0, 0);
        };
      }
    } else if (type === ReportType.GROUP && members.length > 0) {
      setPresentMembers(members.map(m => m.name));
    }
    initCanvas();
  }, [type, members, initialData]);

  useEffect(() => {
    const start = formData.start_time.split(':');
    const end = formData.end_time.split(':');
    if (start.length === 2 && end.length === 2) {
      const startDate = new Date(0, 0, 0, parseInt(start[0]), parseInt(start[1]), 0);
      const endDate = new Date(0, 0, 0, parseInt(end[0]), parseInt(end[1]), 0);
      let diff = endDate.getTime() - startDate.getTime();
      if (diff < 0) diff += 24 * 60 * 60 * 1000;
      const hours = Math.floor(diff / (1000 * 60 * 60));
      setFormData(prev => ({ ...prev, duration: `${hours} jam` }));
    }
  }, [formData.start_time, formData.end_time]);

  const toggleMember = (name: string) => {
    setPresentMembers(prev => 
      prev.includes(name) ? prev.filter(n => n !== name) : [...prev, name]
    );
  };

  const toggleAllMembers = () => {
    if (presentMembers.length === members.length) {
      setPresentMembers([]);
    } else {
      setPresentMembers(members.map(m => m.name));
    }
  };

  const initCanvas = () => {
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.strokeStyle = '#2563eb';
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
      }
    }
  };

  const startDrawing = (e: any) => {
    setIsDrawing(true);
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (canvas && ctx) {
      const rect = canvas.getBoundingClientRect();
      const clientX = e.clientX || (e.touches && e.touches[0].clientX);
      const clientY = e.clientY || (e.touches && e.touches[0].clientY);
      const x = clientX - rect.left;
      const y = clientY - rect.top;
      ctx.beginPath();
      ctx.moveTo(x, y);
    }
  };

  const stopDrawing = () => {
    setIsDrawing(false);
    const canvas = canvasRef.current;
    if (canvas) {
      setFormData(prev => ({ ...prev, signature: canvas.toDataURL('image/webp', 0.3) }));
    }
  };

  const draw = (e: any) => {
    if (!isDrawing) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const rect = canvas.getBoundingClientRect();
    const clientX = e.clientX || (e.touches && e.touches[0].clientX);
    const clientY = e.clientY || (e.touches && e.touches[0].clientY);
    const x = clientX - rect.left;
    const y = clientY - rect.top;

    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (canvas && ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.beginPath();
      setFormData(prev => ({ ...prev, signature: '' }));
    }
  };

  const handleRefine = async () => {
    if (!formData.content) return;
    setIsRefining(true);
    const refined = await refineJournalContent(formData.content, type === ReportType.GROUP ? "Kelompok" : "Individu");
    setFormData(prev => ({ ...prev, ai_reflection: refined || '' }));
    setIsRefining(false);
  };

  const handleImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setIsProcessingImage(true);
      const reader = new FileReader();
      reader.onloadend = async () => {
        const compressed = await compressImage(reader.result as string);
        setFormData(prev => ({ ...prev, images: [compressed] }));
        setIsProcessingImage(false);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || isProcessingImage) return;

    if (type === ReportType.INDIVIDUAL && !formData.author_name) {
      alert("Pilih nama mahasiswa pelaksana terlebih dahulu.");
      return;
    }

    setIsSubmitting(true);
    try {
      const finalContent = type === ReportType.GROUP 
        ? `KEHADIRAN: ${presentMembers.join(', ')}\n\nDESKRIPSI:\n${formData.content}`
        : formData.content;

      await onSubmit({
        ...formData,
        content: finalContent,
        type: type,
        title: type === ReportType.GROUP ? formData.title : `[INDIVIDU] ${formData.author_name} - ${formData.title}`
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/70 backdrop-blur-md z-[500] flex items-center justify-center p-4">
      <div className="bg-white rounded-[2rem] w-full max-w-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in duration-300 flex flex-col max-h-[95vh] border border-slate-100">
        
        <div className={`px-10 py-7 flex items-center text-white relative ${initialData ? 'bg-rose-600' : 'bg-[#2563eb]'}`}>
          <button onClick={onClose} type="button" className="absolute left-6 hover:bg-white/20 p-2.5 rounded-full transition-all">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M10 19l-7-7m0 0l7-7m-7 7h18" /></svg>
          </button>
          <div className="w-full text-center">
            <h2 className="text-xl font-black tracking-tight uppercase">{initialData ? 'Merevisi Jurnal' : `Jurnal ${type}`}</h2>
            <p className="text-white/80 text-[9px] font-bold uppercase tracking-[0.2em] mt-1 opacity-80">
              {initialData ? 'Perbaiki laporan berdasarkan feedback DPL' : 'Portal Dokumentasi KKN Kelompok 7'}
            </p>
          </div>
        </div>

        <form onSubmit={handleFormSubmit} className="flex-1 overflow-y-auto p-10 space-y-7 scrollbar-hide bg-white">
          {initialData?.dpl_notes && (
            <div className="p-6 bg-rose-50 border border-rose-100 rounded-3xl animate-in slide-in-from-top-2">
              <p className="text-[10px] font-black text-rose-500 uppercase tracking-widest mb-2 flex items-center gap-2">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" /></svg>
                Feedback DPL untuk Diperbaiki:
              </p>
              <p className="text-xs font-bold text-rose-700 italic leading-relaxed">"{initialData.dpl_notes}"</p>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Hari & Tanggal</label>
              <input required type="date" className="w-full px-6 py-4 rounded-2xl border border-slate-100 bg-slate-50 font-bold text-slate-700 outline-none focus:border-blue-500 transition-all" value={formData.date} onChange={e => setFormData({...formData, date: e.target.value})} />
            </div>
            <div className="space-y-2">
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Bidang Kegiatan</label>
              <select required className="w-full px-6 py-4 rounded-2xl border border-slate-100 bg-slate-50 font-bold text-slate-700 outline-none focus:border-blue-500 transition-all cursor-pointer" value={formData.bidang} onChange={e => setFormData({...formData, bidang: e.target.value})}>
                <option value="Pemberdayaan Masyarakat">Pemberdayaan Masyarakat</option>
                <option value="Keagamaan">Keagamaan</option>
                <option value="Pendidikan">Pendidikan</option>
                <option value="Kesehatan">Kesehatan</option>
                <option value="Lingkungan">Lingkungan</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="space-y-2">
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Mulai</label>
              <input type="time" className="w-full px-6 py-4 rounded-2xl border border-slate-100 bg-slate-50 font-bold text-slate-700 outline-none focus:border-blue-500 transition-all" value={formData.start_time} onChange={e => setFormData({...formData, start_time: e.target.value})} />
            </div>
            <div className="space-y-2">
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Selesai</label>
              <input type="time" className="w-full px-6 py-4 rounded-2xl border border-slate-100 bg-slate-50 font-bold text-slate-700 outline-none focus:border-blue-500 transition-all" value={formData.end_time} onChange={e => setFormData({...formData, end_time: e.target.value})} />
            </div>
            <div className="space-y-2">
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Total Durasi</label>
              <div className="w-full px-6 py-4 rounded-2xl bg-blue-50 text-blue-600 font-black text-center border border-blue-100">{formData.duration}</div>
            </div>
          </div>

          {(type === ReportType.INDIVIDUAL || initialData?.type === ReportType.INDIVIDUAL) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 p-6 bg-slate-50 rounded-[2rem] border border-slate-100">
              <div className="space-y-2">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Pilih Mahasiswa</label>
                <select required className="w-full px-5 py-4 rounded-xl border border-slate-200 bg-white font-black text-slate-700 outline-none focus:border-blue-500 cursor-pointer" value={formData.author_name} onChange={e => {
                  const m = members.find(x => x.name === e.target.value);
                  setFormData({...formData, author_name: e.target.value, author_nim: m?.nim || ''});
                }}>
                  <option value="">Pilih Nama Anda...</option>
                  {members.map(m => <option key={m.id} value={m.name}>{m.name}</option>)}
                </select>
              </div>
              <div className="space-y-2">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">NIM</label>
                <input readOnly className="w-full px-5 py-4 rounded-xl border border-slate-100 bg-slate-200/50 font-black text-slate-400" value={formData.author_nim} placeholder="Auto-filled" />
              </div>
            </div>
          )}

          {(type === ReportType.GROUP || initialData?.type === ReportType.GROUP) && (
            <div className="space-y-4 p-6 bg-slate-50 rounded-[2rem] border border-slate-100">
              <div className="flex items-center justify-between">
                <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Daftar Hadir Anggota</label>
                <button type="button" onClick={toggleAllMembers} className="text-[9px] font-black text-blue-600 uppercase tracking-widest">Toggle All</button>
              </div>
              <div className="grid grid-cols-2 gap-3">
                {members.map((m) => (
                  <label key={m.id} className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition-all ${presentMembers.includes(m.name) ? 'bg-blue-600 border-blue-600 text-white' : 'bg-white border-slate-200 text-slate-400'}`}>
                    <input type="checkbox" className="hidden" checked={presentMembers.includes(m.name)} onChange={() => toggleMember(m.name)} />
                    <span className="text-[9px] font-black uppercase tracking-tight truncate">{m.name}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-6">
            <div className="space-y-2">
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Judul Kegiatan</label>
              <input required className="w-full px-6 py-4 rounded-2xl border border-slate-100 bg-slate-50 font-black text-slate-800 outline-none focus:border-blue-500" placeholder="Judul Kegiatan..." value={formData.title} onChange={e => setFormData({...formData, title: e.target.value})} />
            </div>

            <div className="space-y-2">
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Uraian Detail Kegiatan</label>
              <textarea required rows={5} className="w-full px-6 py-5 rounded-2xl border border-slate-100 bg-slate-50 font-medium text-slate-600 outline-none resize-none focus:border-blue-500" placeholder="Uraikan kegiatan dengan detail..." value={formData.content} onChange={e => setFormData({...formData, content: e.target.value})} />
            </div>
          </div>

          <div className="space-y-3">
             <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Unggah Dokumentasi</label>
             <label className={`block w-full h-48 rounded-3xl border-2 border-dashed ${isProcessingImage ? 'border-blue-400 bg-blue-50' : 'border-slate-200 bg-slate-50'} flex flex-col items-center justify-center cursor-pointer hover:bg-blue-50 transition-all overflow-hidden`}>
                {isProcessingImage ? (
                  <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
                ) : formData.images[0] ? (
                  <img src={formData.images[0]} className="w-full h-full object-cover" alt="Preview" />
                ) : (
                  <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Pilih Foto Kegiatan</span>
                )}
                <input type="file" className="hidden" accept="image/*" onChange={handleImageChange} disabled={isProcessingImage} />
             </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 pt-6 border-t border-slate-100">
             <div className="space-y-4">
                <div className="flex justify-between items-center">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">E-Signature</label>
                  <button type="button" onClick={clearCanvas} className="text-[8px] font-black text-red-500 uppercase tracking-widest">Clear</button>
                </div>
                <canvas ref={canvasRef} width={300} height={130} className="w-full h-32 bg-slate-50 border border-slate-200 rounded-2xl cursor-crosshair shadow-inner" onMouseDown={startDrawing} onMouseMove={draw} onMouseUp={stopDrawing} onMouseOut={stopDrawing} onTouchStart={startDrawing} onTouchMove={draw} onTouchEnd={stopDrawing} />
             </div>

             <div className="bg-gradient-to-br from-blue-50 to-indigo-50 rounded-2xl p-6 border border-blue-100 flex flex-col justify-between">
                <div>
                  <div className="flex justify-between items-center mb-3">
                    <p className="text-[10px] font-black text-blue-600 uppercase tracking-widest">AI Narrator</p>
                    <button type="button" onClick={handleRefine} disabled={isRefining || !formData.content} className="text-[9px] font-black text-blue-700 bg-blue-100 px-3 py-1 rounded-lg">Generate</button>
                  </div>
                  <p className="text-slate-500 text-[10px] font-medium leading-relaxed italic line-clamp-4">"{formData.ai_reflection || "AI akan menyempurnakan narasi Anda."}"</p>
                </div>
             </div>
          </div>

          <div className="pt-10 flex items-center justify-between border-t border-slate-100">
            <button type="button" onClick={onClose} className="text-[10px] font-black text-slate-400 uppercase tracking-widest hover:text-slate-900 transition-colors">Batal</button>
            <button type="submit" disabled={isSubmitting || isProcessingImage} className={`px-12 py-5 rounded-2xl font-black text-[11px] uppercase tracking-widest shadow-2xl active:scale-95 disabled:opacity-50 flex items-center gap-3 text-white ${initialData ? 'bg-rose-600 shadow-rose-200' : 'bg-[#2563eb] shadow-blue-200'}`}>
              {isSubmitting && <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>}
              {initialData ? (isSubmitting ? 'MENGIRIM REVISI...' : 'Kirim Revisi') : (isSubmitting ? 'MENYIMPAN...' : 'Posting Jurnal')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default JournalForm;
