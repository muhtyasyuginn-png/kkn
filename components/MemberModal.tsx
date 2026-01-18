
import React, { useState, useEffect } from 'react';
import { Member } from '../types';

interface MemberModalProps {
  member?: Member | null;
  onClose: () => void;
  onSubmit: (data: { name: string; nim: string; role: string }) => void;
}

const MemberModal: React.FC<MemberModalProps> = ({ member, onClose, onSubmit }) => {
  const [formData, setFormData] = useState({
    name: '',
    nim: '',
    role: ''
  });

  useEffect(() => {
    if (member) {
      setFormData({
        name: member.name,
        nim: member.nim,
        role: member.role
      });
    }
  }, [member]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name || !formData.nim || !formData.role) return;
    onSubmit(formData);
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-md z-[150] flex items-center justify-center p-4">
      <div className="bg-white rounded-[2rem] w-full max-md shadow-2xl overflow-hidden animate-in fade-in zoom-in duration-300 border border-slate-100">
        <div className="px-8 py-6 border-b border-slate-50 flex items-center justify-between">
          <div>
            <h2 className="text-xl font-black text-slate-800">{member ? 'Edit Anggota' : 'Tambah Anggota'}</h2>
            <p className="text-xs text-emerald-600 font-black uppercase tracking-widest mt-0.5">TIM KELOMPOK 7 SIDAMUKTI</p>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-slate-100 rounded-xl transition-colors text-slate-400">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-8 space-y-5">
          <div className="space-y-1.5">
            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Nama Lengkap Mahasiswa</label>
            <input
              required
              autoFocus
              type="text"
              placeholder="Masukkan nama lengkap..."
              className="w-full px-5 py-3.5 rounded-2xl border border-slate-200 focus:border-emerald-500 outline-none transition-all font-semibold text-slate-700 bg-slate-50/50"
              value={formData.name}
              onChange={e => setFormData(prev => ({ ...prev, name: e.target.value }))}
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Nomor Induk Mahasiswa (NIM)</label>
            <input
              required
              type="text"
              placeholder="Contoh: 2024010001"
              className="w-full px-5 py-3.5 rounded-2xl border border-slate-200 focus:border-emerald-500 outline-none transition-all font-semibold text-slate-700 bg-slate-50/50"
              value={formData.nim}
              onChange={e => setFormData(prev => ({ ...prev, nim: e.target.value }))}
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Jabatan / Peran</label>
            <div className="relative">
              <select
                required
                className="w-full px-5 py-3.5 rounded-2xl border border-slate-200 focus:border-emerald-500 outline-none transition-all font-semibold text-slate-700 bg-slate-50/50 appearance-none cursor-pointer"
                value={formData.role}
                onChange={e => setFormData(prev => ({ ...prev, role: e.target.value }))}
              >
                <option value="" disabled>Pilih Jabatan...</option>
                <option value="Ketua">Ketua</option>
                <option value="Wakil Ketua">Wakil Ketua</option>
                <option value="Sekretaris">Sekretaris</option>
                <option value="PDD">PDD</option>
                <option value="Bendahara">Bendahara</option>
                <option value="Anggota">Anggota</option>
              </select>
              <div className="absolute right-5 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M19 9l-7 7-7-7" />
                </svg>
              </div>
            </div>
          </div>

          <div className="pt-4 flex items-center gap-3">
            <button
              type="submit"
              className="flex-1 bg-emerald-600 text-white font-black py-4 rounded-2xl hover:bg-emerald-700 transition-all shadow-xl shadow-emerald-100 active:scale-95"
            >
              {member ? 'Simpan Perubahan' : 'Daftarkan Anggota'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-6 py-4 border border-slate-200 rounded-2xl text-slate-600 font-black hover:bg-slate-50 transition-all active:scale-95"
            >
              Batal
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default MemberModal;
