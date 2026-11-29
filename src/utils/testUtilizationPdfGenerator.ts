import jsPDF from 'jspdf';
import { supabase } from '@/integrations/supabase/client';

export interface TestUtilizationItem {
  serial: number;
  testName: string;
  monthlyBreakdown?: Record<string, number>;
  totalCount: number;
  monthlyUsage: number;
}

export interface TestUtilizationPdfOptions {
  title?: string;
  categoryName?: string;
  periodLabel?: string;
  dateRangeStr: string; // e.g. "(01-09-2026 to 30-11-2026)"
  items: TestUtilizationItem[];
  showMonthlyBreakdown?: boolean;
  download?: boolean;
}

let cachedHospitalSettings: any = null;
const fetchSettings = async () => {
  if (cachedHospitalSettings) return cachedHospitalSettings;
  try {
    const { data } = await supabase.from('hospital_settings').select('*').limit(1).maybeSingle();
    cachedHospitalSettings = data;
    return data;
  } catch {
    return null;
  }
};

const loadImageDataUrl = async (url: string): Promise<string | null> => {
  try {
    const res = await fetch(url);
    const blob = await res.blob();
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
};

export async function generateTestUtilizationPDF(options: TestUtilizationPdfOptions): Promise<void> {
  const {
    title = 'STATISTICAL DATA OF MONTHLY LABORATORY TESTS',
    categoryName,
    periodLabel = 'FOR PREVIOUS THREE MONTHS',
    dateRangeStr,
    items,
    showMonthlyBreakdown = false,
    download = false,
  } = options;

  const hospital = await fetchSettings();
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
  const pageWidth = doc.internal.pageSize.getWidth(); // 210mm
  const pageHeight = doc.internal.pageSize.getHeight(); // 297mm
  const marginX = 16;
  const contentWidth = pageWidth - marginX * 2; // 178mm

  const logoUrl = hospital?.logo_url || '/logo.png';
  let logoData: string | null = null;
  try {
    logoData = await loadImageDataUrl(logoUrl);
  } catch {
    logoData = null;
  }

  const hospitalName = (hospital?.hospital_name || 'SOUTH WEST HEALTH COMPLEX KOHAT').toUpperCase();
  const hospitalAddress = hospital?.hospital_address || 'Bahawalnagar, Pindi Road Kohat';
  const hospitalPhone = hospital?.contact_number || '0922-517744 / 0332-9610343';

  let currentY = 14;

  const drawHeader = () => {
    // 1. Logo (Left)
    if (logoData) {
      try {
        doc.addImage(logoData, 'PNG', marginX, currentY, 18, 18);
      } catch {
        // ignore image error
      }
    }

    // Hospital Details
    const headerTextX = logoData ? marginX + 22 : marginX;
    doc.setTextColor(15, 76, 129); // Primary theme color
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(15);
    doc.text(hospitalName, headerTextX, currentY + 6);

    doc.setTextColor(70, 70, 70);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.text(hospitalAddress, headerTextX, currentY + 11.5);
    doc.text(`Tel: ${hospitalPhone}`, headerTextX, currentY + 16);

    // Right side Urdu text / badge
    doc.setTextColor(15, 76, 129);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.text('CENTRAL LABORATORY', pageWidth - marginX, currentY + 7, { align: 'right' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 100, 100);
    doc.text('Utilization & Audit Department', pageWidth - marginX, currentY + 12.5, { align: 'right' });

    currentY += 22;

    // Header dividing line
    doc.setDrawColor(180, 195, 210);
    doc.setLineWidth(0.6);
    doc.line(marginX, currentY, pageWidth - marginX, currentY);

    currentY += 10;

    // 2. Report Main Title (STATISTICAL DATA OF MONTHLY LABORATORY TESTS in all caps)
    doc.setTextColor(25, 30, 45);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    const mainTitle = (title || 'STATISTICAL DATA OF MONTHLY LABORATORY TESTS').toUpperCase();
    doc.text(mainTitle, pageWidth / 2, currentY, { align: 'center' });

    currentY += 5.5;

    // Subtitle with category if not "all"
    if (categoryName && !categoryName.toUpperCase().includes('ALL')) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(15, 76, 129);
      doc.text(categoryName.toUpperCase(), pageWidth / 2, currentY, { align: 'center' });
      currentY += 5;
    }

    // Period Label (e.g. "FOR PREVIOUS THREE MONTHS")
    if (periodLabel) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(60, 60, 60);
      doc.text(periodLabel.toUpperCase(), pageWidth / 2, currentY, { align: 'center' });
      currentY += 4.5;
    }

    // Date Range in parentheses
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(40, 40, 40);
    doc.text(dateRangeStr, pageWidth / 2, currentY, { align: 'center' });

    currentY += 7.5;
  };

  const drawFooter = (pageNum: number, totalPages: number) => {
    const footerY = pageHeight - 26;

    // Signature Area on right
    doc.setDrawColor(90, 90, 90);
    doc.setLineWidth(0.4);
    doc.line(pageWidth - marginX - 52, footerY - 5, pageWidth - marginX - 4, footerY - 5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(60, 60, 60);
    doc.text('Incharge Laboratory / Pathologist', pageWidth - marginX - 28, footerY - 1, { align: 'center' });

    // Warning Banner: "Not Valid for Court"
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(30, 30, 30);
    doc.text('Not Valid for Court', pageWidth / 2, footerY + 6, { align: 'center' });

    // Bottom Band
    doc.setFillColor(15, 76, 129);
    doc.rect(0, pageHeight - 12, pageWidth, 12, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    const bottomText = `${hospitalName}   ·   ${hospitalAddress}   ·   Tel: ${hospitalPhone}`;
    doc.text(bottomText, pageWidth / 2, pageHeight - 5.5, { align: 'center' });
  };

  // Start building page
  drawHeader();

  // Column definitions for the Table (exactly matching the user image)
  const colSerialW = 24;
  const colUsageW = 60;
  const colTestW = contentWidth - colSerialW - colUsageW; // 94mm

  const tableStartX = marginX;
  const rowH = 8.5;

  // Draw Table Header
  const drawTableHeader = (y: number) => {
    doc.setFillColor(243, 245, 248);
    doc.rect(tableStartX, y, contentWidth, rowH, 'FD');
    doc.setDrawColor(140, 150, 165);
    doc.setLineWidth(0.4);

    // Column separators in header
    doc.line(tableStartX + colSerialW, y, tableStartX + colSerialW, y + rowH);
    doc.line(tableStartX + colSerialW + colTestW, y, tableStartX + colSerialW + colTestW, y + rowH);

    // Text in Header
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(30, 35, 45);

    doc.text('S.NO', tableStartX + colSerialW / 2, y + 5.5, { align: 'center' });
    doc.text('TEST', tableStartX + colSerialW + colTestW / 2, y + 5.5, { align: 'center' });
    doc.text('ESTIMATED MONTHLY USAGE', tableStartX + colSerialW + colTestW + colUsageW / 2, y + 5.5, { align: 'center' });

    return y + rowH;
  };

  currentY = drawTableHeader(currentY);

  const maxTableY = pageHeight - 45;

  items.forEach((item, idx) => {
    // Page overflow check
    if (currentY + rowH > maxTableY) {
      drawFooter(1, 1);
      doc.addPage();
      currentY = 14;
      drawHeader();
      currentY = drawTableHeader(currentY);
    }

    // Row Box
    doc.setDrawColor(170, 180, 195);
    doc.setLineWidth(0.3);
    doc.rect(tableStartX, currentY, contentWidth, rowH);

    // Vertical column divider lines
    doc.line(tableStartX + colSerialW, currentY, tableStartX + colSerialW, currentY + rowH);
    doc.line(tableStartX + colSerialW + colTestW, currentY, tableStartX + colSerialW + colTestW, currentY + rowH);

    // 1. S.NO
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(50, 50, 50);
    doc.text(String(item.serial), tableStartX + colSerialW / 2, currentY + 5.5, { align: 'center' });

    // 2. TEST Name (matches the bold/italic style in reference)
    doc.setFont('helvetica', 'bolditalic');
    doc.setFontSize(9);
    doc.setTextColor(20, 20, 20);
    doc.text(item.testName, tableStartX + colSerialW + colTestW / 2, currentY + 5.5, { align: 'center' });

    // 3. ESTIMATED MONTHLY USAGE
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(25, 30, 45);
    doc.text(String(item.monthlyUsage), tableStartX + colSerialW + colTestW + colUsageW / 2, currentY + 5.5, { align: 'center' });

    currentY += rowH;
  });

  // Draw final footer
  drawFooter(1, 1);

  // Output
  const filename = `SWHC_Lab_Utilization_Report_${dateRangeStr.replace(/[^0-9a-zA-Z]/g, '_')}.pdf`;
  if (download) {
    doc.save(filename);
  } else {
    const pdfBlobUrl = doc.output('bloburl');
    window.open(pdfBlobUrl, '_blank');
  }
}
