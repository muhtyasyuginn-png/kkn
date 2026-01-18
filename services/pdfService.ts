
import { jsPDF } from "jspdf";
import "jspdf-autotable";
import { JournalEntry, BrandingConfig } from "../types";

/**
 * Fungsi helper untuk mengecilkan dimensi dan mengompresi gambar base64
 * guna menjaga ukuran file PDF tetap kecil (Target < 1MB)
 * Menggunakan WebP untuk efisiensi maksimal.
 */
const processImage = (base64Str: string, maxWidth = 800, quality = 0.5): Promise<string> => {
  return new Promise((resolve) => {
    const img = new Image();
    img.src = base64Str;
    img.onload = () => {
      const canvas = document.createElement('canvas');
      let width = img.width;
      let height = img.height;

      // Pertahankan aspect ratio
      if (width > maxWidth) {
        height = (maxWidth / width) * height;
        width = maxWidth;
      }

      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        // Gunakan background putih untuk JPEG/WebP jika sumbernya transparan
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
      }
      
      // Export sebagai WebP dengan kualitas rendah-menengah
      const output = canvas.toDataURL('image/webp', quality);
      // Fallback jika browser tidak support WebP di canvas (sangat jarang)
      if (output.startsWith('data:image/webp')) {
        resolve(output);
      } else {
        resolve(canvas.toDataURL('image/jpeg', quality + 0.1));
      }
    };
    img.onerror = () => resolve(base64Str); 
  });
};

export const downloadJournalPDF = async (entry: JournalEntry, branding: BrandingConfig, dplName: string) => {
  // Inisialisasi PDF dengan kompresi internal diaktifkan
  const doc = new jsPDF({
    orientation: "p",
    unit: "mm",
    format: "a4",
    compress: true 
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 20;

  // Helper untuk fetch image luar (QR Code)
  const getBase64ImageFromUrl = async (url: string): Promise<string> => {
    const response = await fetch(url);
    const blob = await response.blob();
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  };

  // --- HEADER ---
  doc.setFillColor(37, 99, 235); // Blue theme
  doc.rect(0, 0, pageWidth, 40, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text(branding.campusName.toUpperCase(), pageWidth / 2, 15, { align: "center" });
  
  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.text(`LAPORAN HARIAN KKN - ${entry.type.toUpperCase()}`, pageWidth / 2, 22, { align: "center" });
  
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text(branding.groupInfo.toUpperCase(), pageWidth / 2, 30, { align: "center" });

  // --- CONTENT SECTION ---
  let cursorY = 55;

  doc.setTextColor(40, 40, 40);
  doc.setFontSize(14);
  doc.setFont("helvetica", "bold");
  doc.text(entry.title.toUpperCase(), margin, cursorY);
  cursorY += 8;

  // Metadata Table
  (doc as any).autoTable({
    startY: cursorY,
    margin: { left: margin, right: margin },
    theme: "plain",
    styles: { fontSize: 8.5, cellPadding: 1.5 },
    columnStyles: { 0: { fontStyle: "bold", width: 35 } },
    body: [
      ["Hari / Tanggal", `: ${entry.date}`],
      ["Waktu Kegiatan", `: ${entry.start_time} - ${entry.end_time} (${entry.duration})`],
      ["Bidang Kegiatan", `: ${entry.bidang || "-"}`],
      ["Pelaksana", `: ${entry.author_name || "Kelompok"} (${entry.author_nim || "-"})`],
      ["Status Laporan", `: ${entry.status}`],
    ],
  });

  cursorY = (doc as any).lastAutoTable.finalY + 8;

  // Activity Description
  doc.setFontSize(10);
  doc.setFont("helvetica", "bold");
  doc.text("DESKRIPSI KEGIATAN", margin, cursorY);
  cursorY += 5;
  
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  const splitDescription = doc.splitTextToSize(entry.content, pageWidth - margin * 2);
  doc.text(splitDescription, margin, cursorY);
  cursorY += (splitDescription.length * 4.5) + 8;

  // Documentation Image (WebP Optimized)
  if (entry.images && entry.images.length > 0) {
    try {
      const optimizedImg = await processImage(entry.images[0], 800, 0.5);
      
      const imgWidth = pageWidth - margin * 2;
      const imgHeight = 85;
      
      if (cursorY + imgHeight > 260) {
        doc.addPage();
        cursorY = 20;
      }
      
      doc.setFont("helvetica", "bold");
      doc.text("DOKUMENTASI KEGIATAN", margin, cursorY);
      cursorY += 4;
      
      // Deteksi format untuk parameter addImage
      const format = optimizedImg.startsWith('data:image/webp') ? 'WEBP' : 'JPEG';
      doc.addImage(optimizedImg, format, margin, cursorY, imgWidth, imgHeight, undefined, 'FAST');
      cursorY += imgHeight + 12;
    } catch (e) {
      console.error("Gagal memproses gambar dokumentasi:", e);
    }
  }

  // --- SIGNATURES ---
  if (cursorY + 60 > 280) {
    doc.addPage();
    cursorY = 30;
  }

  const signatureY = cursorY + 5;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  
  // Left: Student
  doc.text("Mahasiswa Pelaksana,", margin, signatureY);
  if (entry.signature) {
    const optimizedSig = await processImage(entry.signature, 300, 0.4);
    const sigFormat = optimizedSig.startsWith('data:image/webp') ? 'WEBP' : 'JPEG';
    doc.addImage(optimizedSig, sigFormat, margin, signatureY + 4, 30, 15, undefined, 'FAST');
  }
  doc.text(`(${entry.author_name || "...................................."})`, margin, signatureY + 30);

  // Right: DPL area
  const rightColumnX = pageWidth - margin - 55;
  doc.text("Mengetahui,", rightColumnX, signatureY);
  doc.text("Dosen Pembimbing Lapangan,", rightColumnX, signatureY + 4);
  
  // Generate QR Code
  const qrData = `Verified: ${dplName} | Activity: ${entry.title} | ${entry.date}`;
  const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=100x100&data=${encodeURIComponent(qrData)}`;
  
  try {
    const qrBase64 = await getBase64ImageFromUrl(qrUrl);
    doc.addImage(qrBase64, "JPEG", rightColumnX + 15, signatureY + 7, 18, 18, undefined, 'FAST');
    
    doc.setFontSize(6.5);
    doc.setTextColor(150, 150, 150);
    doc.text("VALIDATED DIGITAL SIGNATURE", rightColumnX + 10, signatureY + 28);
    doc.setTextColor(40, 40, 40);
    doc.setFontSize(9);
  } catch (err) {
    console.error("QR Code failed", err);
  }
  
  doc.setFont("helvetica", "bold");
  doc.text(dplName || "....................................", rightColumnX, signatureY + 37);
  doc.setLineWidth(0.1);
  doc.line(rightColumnX, signatureY + 38, rightColumnX + 55, signatureY + 38);

  // Save with filename
  const filename = `Jurnal_KKN_${entry.date}_${entry.author_name || "Kelompok"}.pdf`;
  doc.save(filename);
};
