
import React from 'react';
import { Helmet } from 'react-helmet-async';

interface SeoProps {
    title: string;
    description?: string;
    companyName?: string;
    location?: string;
    services?: string[];
    phone?: string;
    rating?: number;
    reviewCount?: number;
    url?: string;
    /** When set, a schema.org JobPosting is emitted so the job can appear in Google's job search. */
    job?: { title: string; description?: string; employmentType?: string; postedDate?: string; location?: string; companyName?: string; salaryRange?: string };
    /** Preview image for link cards. */
    image?: string;
    /** When set, a schema.org Product with its Offer is emitted (marketplace item pages). */
    product?: { name: string; image?: string; price?: string; condition?: string; seller?: string; available?: boolean };
}

export const Seo: React.FC<SeoProps> = ({ title, description, companyName, location, services, phone, rating, reviewCount, url, job, image, product }) => {
    const fullTitle = title === 'Surveyor Scout' ? title : `${title} | Surveyor Scout`;
    const employmentTypeMap: Record<string, string> = { 'Full-time': 'FULL_TIME', 'Part-time': 'PART_TIME', Contract: 'CONTRACTOR', Temporary: 'TEMPORARY', Internship: 'INTERN' };
    let metaDesc = description || "Find the best land surveyors and surveying jobs near you.";
    
    // Dynamic Description Generation
    if (companyName && location) {
        // Built only from what's on file: no service claims the firm hasn't made.
        metaDesc = `${companyName}, ${location}.`;
        if (services && services.length > 0) metaDesc += ` ${services.slice(0, 4).join(', ')}.`;
        if (phone) metaDesc += ` Call ${phone}.`;
    }

    return (
        <Helmet>
            <title>{fullTitle}</title>
            <meta name="description" content={metaDesc} />
            
            {/* Open Graph Tags */}
            <meta property="og:title" content={fullTitle} />
            {url && <link rel="canonical" href={url} />}
            {url && <meta property="og:url" content={url} />}
            <meta property="og:description" content={metaDesc} />
            <meta property="og:type" content={product ? "product" : companyName ? "business.business" : "website"} />
            {image && <meta property="og:image" content={image} />}
            <meta name="twitter:card" content={image ? "summary_large_image" : "summary"} />
            {image && <meta name="twitter:image" content={image} />}
            
            {/* Schema.org markup for LocalBusiness */}
            {companyName && (
                <script type="application/ld+json">
                    {JSON.stringify({
                        "@context": "https://schema.org",
                        "@type": "LocalBusiness",
                        "name": companyName,
                        "address": location ? {
                            "@type": "PostalAddress",
                            "addressLocality": location.split(',')[0],
                            "addressRegion": location.split(',')[1]?.trim()
                        } : undefined,
                        "description": metaDesc,
                        "telephone": phone || undefined,
                        "url": url || undefined,
                        "aggregateRating": rating && reviewCount ? {
                            "@type": "AggregateRating",
                            "ratingValue": rating,
                            "reviewCount": reviewCount
                        } : undefined
                    })}
                </script>
            )}
            {job && (
                <script type="application/ld+json">
                    {JSON.stringify({
                        "@context": "https://schema.org",
                        "@type": "JobPosting",
                        "title": job.title,
                        "description": job.description || job.title,
                        "datePosted": job.postedDate,
                        "employmentType": job.employmentType ? employmentTypeMap[job.employmentType] : undefined,
                        "hiringOrganization": job.companyName ? { "@type": "Organization", "name": job.companyName } : undefined,
                        "jobLocation": job.location ? {
                            "@type": "Place",
                            "address": { "@type": "PostalAddress", "addressLocality": job.location.split(',')[0], "addressRegion": job.location.split(',')[1]?.trim(), "addressCountry": "US" }
                        } : undefined,
                        "baseSalary": job.salaryRange ? { "@type": "MonetaryAmount", "currency": "USD", "value": { "@type": "QuantitativeValue", "description": job.salaryRange } } : undefined,
                        "url": url || undefined
                    })}
                </script>
            )}
            {product && (() => {
                const p = product.price?.match(/^([\d.,]+)\s*([A-Z]{3})$/);
                const c = (product.condition || '').toLowerCase();
                const condition = /refurb/.test(c) ? 'RefurbishedCondition' : /used|pre-owned|parts/.test(c) ? 'UsedCondition' : c.startsWith('new') ? 'NewCondition' : undefined;
                return (
                    <script type="application/ld+json">
                        {JSON.stringify({
                            "@context": "https://schema.org",
                            "@type": "Product",
                            "name": product.name,
                            "image": product.image || undefined,
                            "description": metaDesc,
                            "offers": p ? {
                                "@type": "Offer",
                                "price": p[1].replace(/,/g, ''),
                                "priceCurrency": p[2],
                                "itemCondition": condition ? `https://schema.org/${condition}` : undefined,
                                "availability": `https://schema.org/${product.available === false ? 'SoldOut' : 'InStock'}`,
                                "seller": product.seller ? { "@type": "Organization", "name": product.seller } : undefined,
                                "url": url || undefined
                            } : undefined
                        })}
                    </script>
                );
            })()}
        </Helmet>
    );
};
