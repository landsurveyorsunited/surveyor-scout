import jsPDF from 'jspdf';
import { Company } from '../types.ts';

export interface PDFExportOptions {
  searchTerm?: string;
  stateFilter?: string;
  specializationFilter?: string;
  servicesFilter?: string;
  experienceFilter?: string;
  ratingFilter?: number;
}

export const exportSurveyorsToPDF = (
  companies: Company[],
  options: PDFExportOptions = {}
) => {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  let y = 20;

  // Header Banner
  doc.setFillColor(26, 26, 26); // Dark primary
  doc.rect(0, 0, pageWidth, 28, 'F');

  // Accent Line
  doc.setFillColor(255, 153, 0); // Brand accent orange
  doc.rect(0, 28, pageWidth, 2, 'F');

  // App Title
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('SURVEYOR SCOUT', margin, 14);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(200, 200, 200);
  doc.text('Professional Land Surveyor Directory & Search Report', margin, 21);

  // Date Timestamp
  const now = new Date();
  const dateStr = now.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
  doc.text(`Generated: ${dateStr}`, pageWidth - margin, 14, { align: 'right' });
  doc.text(`Total Records: ${companies.length}`, pageWidth - margin, 21, { align: 'right' });

  y = 38;

  // Active Filters Summary Box
  const activeFilters: string[] = [];
  if (options.searchTerm) activeFilters.push(`Search: "${options.searchTerm}"`);
  if (options.stateFilter && options.stateFilter !== 'all') activeFilters.push(`State: ${options.stateFilter}`);
  if (options.specializationFilter && options.specializationFilter !== 'all') activeFilters.push(`Specialization: ${options.specializationFilter}`);
  if (options.servicesFilter && options.servicesFilter !== 'all') activeFilters.push(`Services: ${options.servicesFilter}`);
  if (options.experienceFilter && options.experienceFilter !== 'all') activeFilters.push(`Exp: ${options.experienceFilter} yrs`);
  if (options.ratingFilter && options.ratingFilter > 0) activeFilters.push(`Min Rating: ${options.ratingFilter}+ Stars`);

  doc.setFillColor(245, 247, 250);
  doc.setDrawColor(220, 225, 230);
  doc.roundedRect(margin, y, pageWidth - (margin * 2), 16, 2, 2, 'FD');

  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(40, 40, 40);
  doc.text('Search Parameters & Active Filters:', margin + 4, y + 6);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(80, 80, 80);
  const filterText = activeFilters.length > 0 ? activeFilters.join('  |  ') : 'All Surveying Firms (No filters applied)';
  doc.text(filterText.length > 95 ? filterText.substring(0, 92) + '...' : filterText, margin + 4, y + 11);

  y += 24;

  if (companies.length === 0) {
    doc.setFontSize(12);
    doc.setTextColor(120, 120, 120);
    doc.text('No land surveying firms found matching the specified criteria.', margin, y + 10);
  } else {
    // List Companies
    companies.forEach((company, index) => {
      // Check if we need a page break
      if (y + 35 > pageHeight - 15) {
        doc.addPage();
        y = 20;

        // Mini Header on subsequent pages
        doc.setFillColor(26, 26, 26);
        doc.rect(0, 0, pageWidth, 12, 'F');
        doc.setTextColor(255, 255, 255);
        doc.setFontSize(9);
        doc.setFont('helvetica', 'bold');
        doc.text('SURVEYOR SCOUT REPORT (Continued)', margin, 8);
        y = 20;
      }

      // Company Card Box
      doc.setFillColor(252, 253, 255);
      doc.setDrawColor(225, 230, 235);
      doc.roundedRect(margin, y, pageWidth - (margin * 2), 32, 2, 2, 'FD');

      // Index Tag
      doc.setFillColor(255, 153, 0);
      doc.rect(margin, y, 3, 32, 'F');

      // Company Name & Verified
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(20, 20, 20);
      const nameText = `${index + 1}. ${company.name}${company.isVerified ? ' [VERIFIED]' : ''}`;
      doc.text(nameText, margin + 6, y + 7);

      // Location & Rating
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(90, 90, 90);
      const locRating = `${company.address.city}, ${company.address.state} ${company.address.zip}  *  Rating: ${company.rating.toFixed(1)}/5.0 (${company.reviewCount} reviews)`;
      doc.text(locRating, margin + 6, y + 12);

      // Specialization / Services
      const specs = company.specialization && company.specialization.length > 0 
        ? company.specialization.join(', ') 
        : (company.services.slice(0, 4).join(', ') || 'Land Surveying Services');
      doc.setFontSize(8.5);
      doc.setTextColor(60, 60, 60);
      doc.text(`Specializations/Services: ${specs.length > 70 ? specs.substring(0, 67) + '...' : specs}`, margin + 6, y + 18);

      // Contact & Phone/Email/Website
      const phone = company.phone || 'N/A';
      const email = company.email || 'Contact via Profile';
      const website = company.website ? company.website.replace(/^https?:\/\//, '') : 'N/A';
      const exp = company.yearsInBusiness ? `${company.yearsInBusiness} yrs in business` : 'Established Firm';

      doc.setTextColor(40, 40, 40);
      doc.setFont('helvetica', 'bold');
      doc.text(`Phone: ${phone}  |  Email: ${email}  |  Web: ${website}  |  ${exp}`, margin + 6, y + 25);

      y += 36;
    });
  }

  // Footer on all pages
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(150, 150, 150);
    doc.text(
      `Page ${i} of ${totalPages}  --  Surveyor Scout Land Surveyor Directory (https://land-surveyors-united.com)`,
      pageWidth / 2,
      pageHeight - 8,
      { align: 'center' }
    );
  }

  // Download filename
  const cleanTerm = options.searchTerm ? options.searchTerm.replace(/[^a-zA-Z0-9]/g, '_') : 'directory';
  const filename = `Surveyor_Scout_${cleanTerm}_${now.toISOString().slice(0, 10)}.pdf`;
  doc.save(filename);
};

export interface ProfilePDFOptions {
  rating?: number;
  reviewCount?: number;
  profileUrl?: string;
}

export const exportSurveyorProfileToPDF = (
  company: Company,
  options: ProfilePDFOptions = {}
) => {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 16;
  const contentWidth = pageWidth - margin * 2;
  const rating = options.rating ?? company.rating ?? 0;
  const reviewCount = options.reviewCount ?? company.reviews?.length ?? company.reviewCount ?? 0;
  const yearsExp = company.yearsInBusiness || company.experienceYears;
  const principalName = company.contactPerson || '';

  const specialties = Array.from(
    new Set([...(company.specialization || []), ...(company.services || [])])
  ).filter(Boolean);

  const credentials = Array.from(
    new Set([...(company.certifications || []), ...(company.licenses || [])])
  ).filter(Boolean);

  const fullAddress = [
    company.address?.street,
    [company.address?.city, company.address?.state].filter(Boolean).join(', '),
    company.address?.zip,
  ]
    .filter(Boolean)
    .join(' ')
    .trim();

  const now = new Date();
  const dateStr = now.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  let y = 0;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > pageHeight - 18) {
      doc.addPage();
      doc.setFillColor(17, 24, 39);
      doc.rect(0, 0, pageWidth, 12, 'F');
      doc.setFillColor(255, 153, 0);
      doc.rect(0, 12, pageWidth, 1, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(255, 255, 255);
      doc.text(`SURVEYOR SCOUT  ·  ${company.name}`, margin, 8);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(180, 188, 200);
      doc.text('Professional Profile (Continued)', pageWidth - margin, 8, { align: 'right' });
      y = 22;
    }
  };

  const drawSectionHeading = (title: string) => {
    ensureSpace(16);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(17, 24, 39);
    doc.text(title, margin, y);
    y += 2.5;
    doc.setDrawColor(255, 153, 0);
    doc.setLineWidth(0.6);
    doc.line(margin, y, margin + 28, y);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.25);
    doc.line(margin + 28, y, pageWidth - margin, y);
    y += 6;
  };

  // Top Executive Banner
  doc.setFillColor(17, 24, 39);
  doc.rect(0, 0, pageWidth, 34, 'F');
  doc.setFillColor(255, 153, 0);
  doc.rect(0, 34, pageWidth, 2, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(255, 153, 0);
  doc.text('SURVEYOR SCOUT', margin, 11);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(203, 213, 225);
  doc.text('Verified Professional Land Surveyor Dossier', margin, 16.5);
  doc.text(`Exported ${dateStr}`, pageWidth - margin, 11, { align: 'right' });
  doc.text(
    `Status: ${company.verificationLevel || (company.isVerified ? 'Verified Business' : 'Directory Listing')}`,
    pageWidth - margin,
    16.5,
    { align: 'right' }
  );

  // Company Title in Banner
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(255, 255, 255);
  const titleLines = doc.splitTextToSize(company.name, contentWidth);
  doc.text(titleLines[0] || company.name, margin, 26.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(226, 232, 240);
  const subtitleText = [
    principalName,
    company.address?.city && company.address?.state
      ? `${company.address.city}, ${company.address.state}`
      : '',
  ]
    .filter(Boolean)
    .join('  ·  ');
  doc.text(subtitleText, margin, 31.5);

  y = 44;

  // Snapshot Metrics Strip (4 clean columns)
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, y, contentWidth, 18, 2, 2, 'FD');

  const metrics = [
    {
      label: 'CLIENT RATING',
      value: rating > 0 ? `${rating.toFixed(1)} / 5.0 (${reviewCount})` : 'New Listing',
    },
    {
      label: 'EXPERIENCE',
      value: yearsExp ? `${yearsExp} Years` : 'Not listed',
    },
    {
      label: 'SERVICE RADIUS',
      value: company.serviceRadius ? `${company.serviceRadius} Miles` : 'Not listed',
    },
    {
      label: 'AVAILABILITY',
      value: company.availability
        ? company.availability.charAt(0).toUpperCase() + company.availability.slice(1)
        : 'Not listed',
    },
  ];

  const colW = contentWidth / 4;
  metrics.forEach((m, idx) => {
    const x = margin + idx * colW + 4;
    if (idx > 0) {
      doc.setDrawColor(226, 232, 240);
      doc.line(margin + idx * colW, y + 3, margin + idx * colW, y + 15);
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(m.label, x, y + 6.5);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(m.value, x, y + 13);
  });

  y += 26;

  // Tagline / Practice Summary
  if (company.tagline || company.mission || company.cultureDescription) {
    drawSectionHeading('Practice Overview');
    const overviewText = [company.tagline, company.mission || company.cultureDescription]
      .filter(Boolean)
      .join('\n\n');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(51, 65, 85);
    const wrapped = doc.splitTextToSize(overviewText, contentWidth);
    wrapped.forEach((line: string) => {
      ensureSpace(6);
      doc.text(line, margin, y);
      y += 4.8;
    });
    y += 4;
  }

  // Contact & Office Details (2-column grid)
  drawSectionHeading('Direct Contact & Office Information');
  const contactRows: Array<[string, string]> = [
    ['Principal / Contact', principalName || 'Not listed'],
    ['Phone', company.phone || 'Not listed'],
    ['Email', company.email || 'Not listed'],
    ['Website', company.website || 'Not listed'],
    ['Office Address', fullAddress || 'Not listed'],
    [
      'Coordinates',
      company.location
        ? `${Number(company.location.lat).toFixed(4)}° N, ${Math.abs(Number(company.location.lng)).toFixed(4)}° W`
        : 'N/A',
    ],
  ];

  contactRows.forEach(([label, val]) => {
    ensureSpace(7);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text(`${label}:`, margin, y);

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(15, 23, 42);
    const valLines = doc.splitTextToSize(val, contentWidth - 42);
    doc.text(valLines, margin + 40, y);
    y += Math.max(5.5, valLines.length * 4.5 + 1);
  });
  y += 4;

  // Licenses & Professional Certifications
  drawSectionHeading('Licenses & Professional Qualifications');
  if (credentials.length > 0) {
    credentials.forEach((cred) => {
      ensureSpace(6);
      doc.setFillColor(16, 185, 129);
      doc.circle(margin + 1.5, y - 1.2, 1, 'F');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(30, 41, 59);
      const credLines = doc.splitTextToSize(cred, contentWidth - 8);
      doc.text(credLines, margin + 5, y);
      y += Math.max(5.5, credLines.length * 4.5 + 1);
    });
  } else {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.text('State-licensed land surveying practice (contact office for state license numbers).', margin, y);
    y += 6;
  }
  y += 4;

  // Specialties & Services Offered (2-column layout)
  drawSectionHeading('Specialties & Surveying Services');
  const serviceList =
    specialties.length > 0
      ? specialties
      : ['Not listed yet'];
  const halfCol = (contentWidth - 6) / 2;

  for (let i = 0; i < serviceList.length; i += 2) {
    ensureSpace(7);
    const leftItem = serviceList[i];
    const rightItem = serviceList[i + 1];

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(30, 41, 59);

    doc.setFillColor(255, 153, 0);
    doc.circle(margin + 1.5, y - 1.1, 0.9, 'F');
    const leftLines = doc.splitTextToSize(leftItem, halfCol - 6);
    doc.text(leftLines, margin + 5, y);

    let rightLines: string[] = [];
    if (rightItem) {
      doc.setFillColor(255, 153, 0);
      doc.circle(margin + halfCol + 7.5, y - 1.1, 0.9, 'F');
      rightLines = doc.splitTextToSize(rightItem, halfCol - 6);
      doc.text(rightLines, margin + halfCol + 11, y);
    }

    const maxRowLines = Math.max(leftLines.length, rightLines.length, 1);
    y += maxRowLines * 4.6 + 1.4;
  }
  y += 4;

  // Primary Service Area
  if (company.serviceArea && company.serviceArea.length > 0) {
    drawSectionHeading('Primary Service Area');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(51, 65, 85);
    const areaText = company.serviceArea.join('  ·  ');
    const areaLines = doc.splitTextToSize(areaText, contentWidth);
    areaLines.forEach((line: string) => {
      ensureSpace(6);
      doc.text(line, margin, y);
      y += 4.8;
    });
    y += 4;
  }

  // Open Positions (if hiring)
  if (company.jobs && company.jobs.length > 0) {
    drawSectionHeading(`Open Positions (${company.jobs.length})`);
    company.jobs.slice(0, 4).forEach((job) => {
      ensureSpace(12);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(15, 23, 42);
      doc.text(job.title, margin, y);
      y += 4.4;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(100, 116, 139);
      const jobMeta = [job.employmentType, job.experienceLevel, job.location, job.salaryRange]
        .filter(Boolean)
        .join('  ·  ');
      doc.text(jobMeta, margin, y);
      y += 6;
    });
    y += 2;
  }

  // Recent Client Reviews
  const publishedReviews = (company.reviews || []).filter(
    (r) => !r.status || r.status === 'published'
  );
  if (publishedReviews.length > 0) {
    drawSectionHeading('Recent Client Reviews');
    publishedReviews.slice(0, 3).forEach((review) => {
      ensureSpace(18);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(15, 23, 42);
      doc.text(
        `${review.author}  ·  ${Number(review.rating).toFixed(1)} / 5.0 Stars`,
        margin,
        y
      );
      if (review.date) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(100, 116, 139);
        doc.text(review.date, pageWidth - margin, y, { align: 'right' });
      }
      y += 4.5;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.8);
      doc.setTextColor(51, 65, 85);
      const commentLines = doc.splitTextToSize(`"${review.text}"`, contentWidth);
      commentLines.forEach((line: string) => {
        ensureSpace(5);
        doc.text(line, margin, y);
        y += 4.3;
      });
      y += 3.5;
    });
  }

  // Footer on all pages
  const totalPages = doc.getNumberOfPages();
  const profileLink = options.profileUrl || (typeof window !== 'undefined' ? window.location.href : '');
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.25);
    doc.line(margin, pageHeight - 13, pageWidth - margin, pageHeight - 13);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(120, 130, 145);
    const footerLeft = profileLink
      ? `Surveyor Scout Profile: ${profileLink.length > 72 ? profileLink.slice(0, 69) + '...' : profileLink}`
      : 'Surveyor Scout Professional Land Surveyor Directory';
    doc.text(footerLeft, margin, pageHeight - 8);
    doc.text(`Page ${i} of ${totalPages}`, pageWidth - margin, pageHeight - 8, {
      align: 'right',
    });
  }

  const safeSlug = (company.slug || company.name)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
  doc.save(`Surveyor_Profile_${safeSlug}_${now.toISOString().slice(0, 10)}.pdf`);
};
