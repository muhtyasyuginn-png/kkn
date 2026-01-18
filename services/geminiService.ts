
import { GoogleGenAI } from "@google/genai";

// Initialize Gemini API
const getApiKey = () => {
  if (typeof process !== 'undefined' && process.env && process.env.API_KEY) {
    return process.env.API_KEY;
  }
  // @ts-ignore
  if (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_API_KEY) {
    // @ts-ignore
    return import.meta.env.VITE_API_KEY;
  }
  return '';
};

export const refineJournalContent = async (content: string, type: string) => {
  try {
    const apiKey = getApiKey();
    if (!apiKey) {
      console.warn("Gemini API Key tidak ditemukan. Menggunakan konten asli.");
      return content;
    }

    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: `Tolong perbaiki dan buatkan narasi yang lebih formal, rapi, dan sistematis untuk laporan jurnal kegiatan KKN ${type} berikut. Pastikan menggunakan bahasa Indonesia yang baik dan benar (EYD):

"${content}"`,
      config: {
        temperature: 0.7,
        topP: 0.95,
      },
    });

    return response.text || content;
  } catch (error) {
    console.error("Gemini API Error:", error);
    return content;
  }
};

export const generateWeeklySummary = async (entries: string[]) => {
  try {
    const apiKey = getApiKey();
    if (!apiKey) return "Gagal menghasilkan ringkasan: API Key tidak ditemukan.";

    const ai = new GoogleGenAI({ apiKey });
    const combinedContent = entries.join("\n---\n");
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: `Berikut adalah kumpulan kegiatan KKN dalam satu minggu. Tolong buatkan ringkasan (summary) kegiatan mingguan yang komprehensif untuk laporan akhir:

${combinedContent}`,
      config: {
        temperature: 0.5,
      },
    });

    return response.text || "Gagal menghasilkan ringkasan otomatis.";
  } catch (error) {
    console.error("Gemini API Summary Error:", error);
    return "Gagal menghasilkan ringkasan otomatis.";
  }
};
