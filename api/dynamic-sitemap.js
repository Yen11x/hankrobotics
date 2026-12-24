const { query } = require('./lib/db');

function escapeXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

const STATIC_PAGES = [
  "/",
  "/about",
  "/blog",
  "/building-facade-cleaning/florida",
  "/building-facade-cleaning/florida/boca-raton",
  "/building-facade-cleaning/florida/coral-gables",
  "/building-facade-cleaning/florida/fort-lauderdale",
  "/building-facade-cleaning/florida/golden-beach",
  "/building-facade-cleaning/florida/jupiter",
  "/building-facade-cleaning/florida/key-biscayne",
  "/building-facade-cleaning/florida/miami-beach",
  "/building-facade-cleaning/florida/palm-beach",
  "/building-facade-cleaning/florida/pinecrest",
  "/building-facade-cleaning/florida/wellington",
  "/building-facade-washing",
  "/building-facade-washing/florida/boca-raton",
  "/building-facade-washing/florida/coral-gables",
  "/building-facade-washing/florida/fort-lauderdale",
  "/building-facade-washing/florida/golden-beach",
  "/building-facade-washing/florida/jupiter",
  "/building-facade-washing/florida/key-biscayne",
  "/building-facade-washing/florida/miami-beach",
  "/building-facade-washing/florida/pinecrest",
  "/building-facade-washing/florida/wellington",
  "/contact",
  "/driveway-sidewalk-pressure-cleaning",
  "/driveway-sidewalk-pressure-cleaning/florida",
  "/driveway-sidewalk-pressure-cleaning/florida/boca-raton",
  "/driveway-sidewalk-pressure-cleaning/florida/coral-gables",
  "/driveway-sidewalk-pressure-cleaning/florida/fort-lauderdale",
  "/driveway-sidewalk-pressure-cleaning/florida/golden-beach",
  "/driveway-sidewalk-pressure-cleaning/florida/jupiter",
  "/driveway-sidewalk-pressure-cleaning/florida/key-biscayne",
  "/driveway-sidewalk-pressure-cleaning/florida/miami-beach",
  "/driveway-sidewalk-pressure-cleaning/florida/palm-beach",
  "/driveway-sidewalk-pressure-cleaning/florida/pinecrest",
  "/driveway-sidewalk-pressure-cleaning/florida/wellington",
  "/drone-window-cleaning/florida/boca-raton",
  "/drone-window-cleaning/florida/coral-gables",
  "/drone-window-cleaning/florida/fort-lauderdale",
  "/drone-window-cleaning/florida/golden-beach",
  "/drone-window-cleaning/florida/jupiter",
  "/drone-window-cleaning/florida/key-biscayne",
  "/drone-window-cleaning/florida/miami-beach",
  "/drone-window-cleaning/florida/palm-beach",
  "/drone-window-cleaning/florida/pinecrest",
  "/drone-window-cleaning/florida/wellington",
  "/industries/apartments-condos",
  "/industries/commercial-real-estate",
  "/industries/hospitality-hotels",
  "/industries/solar-farms",
  "/industries/water-towers-tanks",
  "/infrastructure-cleaning",
  "/infrastructure-cleaning/florida",
  "/infrastructure-cleaning/florida/boca-raton",
  "/infrastructure-cleaning/florida/coral-gables",
  "/infrastructure-cleaning/florida/fort-lauderdale",
  "/infrastructure-cleaning/florida/golden-beach",
  "/infrastructure-cleaning/florida/jupiter",
  "/infrastructure-cleaning/florida/key-biscayne",
  "/infrastructure-cleaning/florida/miami-beach",
  "/infrastructure-cleaning/florida/pinecrest",
  "/infrastructure-cleaning/florida/wellington",
  "/locations/florida",
  "/locations/hialeah",
  "/locations/key-biscayne",
  "/locations/miami",
  "/locations/miami-beach",
  "/locations/miami-lakes",
  "/locations/miami-springs",
  "/locations/north-bay-village",
  "/locations/north-miami",
  "/locations/sunny-isles-beach",
  "/locations/surfside",
  "/our-process",
  "/patios-cleaning/florida",
  "/patios-cleaning/florida/boca-raton",
  "/patios-cleaning/florida/coral-gables",
  "/patios-cleaning/florida/fort-lauderdale",
  "/patios-cleaning/florida/golden-beach",
  "/patios-cleaning/florida/jupiter",
  "/patios-cleaning/florida/key-biscayne",
  "/patios-cleaning/florida/miami-beach",
  "/patios-cleaning/florida/palm-beach",
  "/patios-cleaning/florida/wellington",
  "/paver-cleaning-and-sealing",
  "/paver-cleaning-and-sealing/florida",
  "/paver-cleaning-and-sealing/florida/boca-raton",
  "/paver-cleaning-and-sealing/florida/coral-gables",
  "/paver-cleaning-and-sealing/florida/fort-lauderdale",
  "/paver-cleaning-and-sealing/florida/golden-beach",
  "/paver-cleaning-and-sealing/florida/jupiter",
  "/paver-cleaning-and-sealing/florida/key-biscayne",
  "/paver-cleaning-and-sealing/florida/miami-beach",
  "/paver-cleaning-and-sealing/florida/palm-beach",
  "/paver-cleaning-and-sealing/florida/pinecrest",
  "/paver-cleaning-and-sealing/florida/wellington",
  "/privacy-policy",
  "/property-cleaning-tools",
  "/residential-window-cleaning/florida",
  "/residential-window-cleaning/florida/boca-raton",
  "/residential-window-cleaning/florida/coral-gables",
  "/residential-window-cleaning/florida/fort-lauderdale",
  "/residential-window-cleaning/florida/golden-beach",
  "/residential-window-cleaning/florida/jupiter",
  "/residential-window-cleaning/florida/key-biscayne",
  "/residential-window-cleaning/florida/miami-beach",
  "/residential-window-cleaning/florida/palm-beach",
  "/residential-window-cleaning/florida/pinecrest",
  "/residential-window-cleaning/florida/wellington",
  "/reviews",
  "/roof-cleaning/florida",
  "/roof-cleaning/florida/boca-raton",
  "/roof-cleaning/florida/coral-gables",
  "/roof-cleaning/florida/fort-lauderdale",
  "/roof-cleaning/florida/golden-beach",
  "/roof-cleaning/florida/jupiter",
  "/roof-cleaning/florida/key-biscayne",
  "/roof-cleaning/florida/miami-beach",
  "/roof-cleaning/florida/palm-beach",
  "/roof-cleaning/florida/pinecrest",
  "/roof-cleaning/florida/wellington",
  "/services/building-facade-cleaning",
  "/services/commercial-cleaning-deerfield-beach",
  "/services/commercial-exterior-window-cleaning/florida",
  "/services/commercial-exterior-window-cleaning/florida/hialeah",
  "/services/commercial-exterior-window-cleaning/florida/key-biscayne",
  "/services/commercial-exterior-window-cleaning/florida/miami",
  "/services/commercial-exterior-window-cleaning/florida/miami-beach",
  "/services/commercial-exterior-window-cleaning/florida/north-miami",
  "/services/commercial-exterior-window-cleaning/florida/sunny-isles-beach",
  "/services/commercial-exterior-window-cleaning/florida/surfside",
  "/services/commercial-roof-cleaning-near-me",
  "/services/commercial-window-cleaning",
  "/services/drone-window-cleaning",
  "/services/drone-window-cleaning-near-me",
  "/services/exterior-building-cleaning-near-me",
  "/services/facade-cleaning-near-me",
  "/services/facade-cleaning-sunny-isles",
  "/services/high-rise-cleaning-brickell",
  "/services/high-rise-window-cleaning-near-me",
  "/services/infrastructure-cleaning",
  "/services/pressure-washing-near-me",
  "/services/residential-window-cleaning",
  "/services/roof-cleaning",
  "/services/roof-cleaning-coral-gables",
  "/services/roof-cleaning-near-me",
  "/services/soft-wash-boca-raton",
  "/services/soft-wash-near-me",
  "/services/thermal-scan",
  "/services/water-towers",
  "/services/window-cleaning-miami-beach",
  "/soft-wash-roof-cleaning",
  "/soft-wash-roof-cleaning/florida",
  "/soft-wash-roof-cleaning/florida/boca-raton",
  "/soft-wash-roof-cleaning/florida/coral-gables",
  "/soft-wash-roof-cleaning/florida/fort-lauderdale",
  "/soft-wash-roof-cleaning/florida/golden-beach",
  "/soft-wash-roof-cleaning/florida/jupiter",
  "/soft-wash-roof-cleaning/florida/key-biscayne",
  "/soft-wash-roof-cleaning/florida/miami-beach",
  "/soft-wash-roof-cleaning/florida/palm-beach",
  "/soft-wash-roof-cleaning/florida/pinecrest",
  "/soft-wash-roof-cleaning/florida/wellington",
  "/solar-panel-cleaning",
  "/solar-panel-cleaning/florida/boca-raton",
  "/solar-panel-cleaning/florida/coral-gables",
  "/solar-panel-cleaning/florida/fort-lauderdale",
  "/solar-panel-cleaning/florida/golden-beach",
  "/solar-panel-cleaning/florida/jupiter",
  "/solar-panel-cleaning/florida/key-biscayne",
  "/solar-panel-cleaning/florida/miami-beach",
  "/solar-panel-cleaning/florida/palm-beach",
  "/solar-panel-cleaning/florida/pinecrest",
  "/solar-panel-cleaning/florida/wellington",
  "/terms-of-service",
  "/thermal-imaging-scan-home-inspection/florida",
  "/thermal-imaging-scan-home-inspection/florida/boca-raton",
  "/thermal-imaging-scan-home-inspection/florida/coral-gables",
  "/thermal-imaging-scan-home-inspection/florida/fort-lauderdale",
  "/thermal-imaging-scan-home-inspection/florida/golden-beach",
  "/thermal-imaging-scan-home-inspection/florida/jupiter",
  "/thermal-imaging-scan-home-inspection/florida/key-biscayne",
  "/thermal-imaging-scan-home-inspection/florida/miami-beach",
  "/thermal-imaging-scan-home-inspection/florida/pinecrest",
  "/thermal-imaging-scan-home-inspection/florida/wellington",
  "/water-tower-cleaning/florida/boca-raton",
  "/water-tower-cleaning/florida/coral-gables",
  "/water-tower-cleaning/florida/fort-lauderdale",
  "/water-tower-cleaning/florida/golden-beach",
  "/water-tower-cleaning/florida/jupiter",
  "/water-tower-cleaning/florida/key-biscayne",
  "/water-tower-cleaning/florida/miami-beach",
  "/water-tower-cleaning/florida/pinecrest",
  "/water-tower-cleaning/florida/wellington"
];

module.exports = async (req, res) => {
  try {
    const { rows: posts } = await query(
      'SELECT url_slug, updated_at, created_at FROM news WHERE url_slug IS NOT NULL ORDER BY created_at DESC'
    );

    const baseUrl = 'https://www.hankrobotics.com';
    let xml = '<?xml version="1.0" encoding="UTF-8"?>\n';
    xml += '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n';

    for (const page of STATIC_PAGES) {
      const loc = page === '/' ? baseUrl + '/' : baseUrl + page;
      xml += '  <url>\n';
      xml += '    <loc>' + escapeXml(loc) + '</loc>\n';
      xml += '    <changefreq>weekly</changefreq>\n';
      xml += '    <priority>' + (page === '/' ? '1.0' : '0.8') + '</priority>\n';
      xml += '  </url>\n';
    }

    const seenSlugs = new Set();
    for (const post of posts) {
      const slug = (post.url_slug || '').trim();
      if (!slug || seenSlugs.has(slug.toLowerCase())) continue;
      seenSlugs.add(slug.toLowerCase());
      const lastMod = post.updated_at || post.created_at;
      xml += '  <url>\n';
      xml += '    <loc>' + escapeXml(baseUrl + '/blog/' + encodeURIComponent(slug)) + '</loc>\n';
      if (lastMod) {
        xml += '    <lastmod>' + new Date(lastMod).toISOString().split('T')[0] + '</lastmod>\n';
      }
      xml += '    <changefreq>monthly</changefreq>\n';
      xml += '    <priority>0.7</priority>\n';
      xml += '  </url>\n';
    }

    xml += '</urlset>\n';

    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
    return res.status(200).send(xml);
  } catch (error) {
    console.error('Sitemap generation error:', error);
    return res.status(500).send('Error generating sitemap');
  }
};
