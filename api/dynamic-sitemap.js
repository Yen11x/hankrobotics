const { query } = require('./lib/db');

module.exports = async (req, res) => {
  try {
    // Fetch all blog posts
    const { rows: posts } = await query(
      'SELECT url_slug, updated_at, created_at FROM news ORDER BY created_at DESC'
    );

    const baseUrl = 'https://www.hankrobotics.com';
    
    // Static pages
    const staticPages = [
      '',
      '/about',
      '/our-process',
      '/contact',
      '/infrastructure-cleaning/florida',
      '/patios-cleaning/florida',
      '/thermal-imaging-scan-home-inspection/florida',
      '/driveway-sidewalk-pressure-cleaning/florida',
      '/building-facade-cleaning/florida',
      '/roof-cleaning/florida',
      '/building-facade-washing',
      '/driveway-sidewalk-pressure-cleaning',
      '/solar-panel-cleaning',
      '/infrastructure-cleaning',
      '/blog',
      '/property-cleaning-tools',
      '/soft-wash-roof-cleaning',
      '/drone-window-cleaning/florida/palm-beach',
      '/drone-window-cleaning/florida/coral-gables',
      '/building-facade-cleaning/florida/palm-beach',
      '/building-facade-cleaning/florida/coral-gables',
      '/building-facade-washing/florida/coral-gables',
      '/driveway-sidewalk-pressure-cleaning/florida/palm-beach',
      '/driveway-sidewalk-pressure-cleaning/florida/coral-gables',
      '/thermal-imaging-scan-home-inspection/florida/coral-gables',
      '/water-tower-cleaning/florida/coral-gables',
      '/infrastructure-cleaning/florida/coral-gables',
      '/drone-window-cleaning/florida/fort-lauderdale',
      '/building-facade-cleaning/florida/fort-lauderdale',
      '/building-facade-washing/florida/fort-lauderdale',
      '/driveway-sidewalk-pressure-cleaning/florida/fort-lauderdale',
      '/thermal-imaging-scan-home-inspection/florida/fort-lauderdale',
      '/water-tower-cleaning/florida/fort-lauderdale',
      '/infrastructure-cleaning/florida/fort-lauderdale',
      '/drone-window-cleaning/florida/wellington',
      '/building-facade-cleaning/florida/wellington',
      '/building-facade-washing/florida/wellington',
      '/driveway-sidewalk-pressure-cleaning/florida/wellington',
      '/thermal-imaging-scan-home-inspection/florida/wellington',
      '/water-tower-cleaning/florida/wellington',
      '/infrastructure-cleaning/florida/wellington',
      '/drone-window-cleaning/florida/miami-beach',
      '/building-facade-cleaning/florida/miami-beach',
      '/building-facade-washing/florida/miami-beach',
      '/driveway-sidewalk-pressure-cleaning/florida/miami-beach',
      '/thermal-imaging-scan-home-inspection/florida/miami-beach',
      '/water-tower-cleaning/florida/miami-beach',
      '/infrastructure-cleaning/florida/miami-beach',
      '/drone-window-cleaning/florida/key-biscayne',
      '/building-facade-cleaning/florida/key-biscayne',
      '/building-facade-washing/florida/key-biscayne',
      '/driveway-sidewalk-pressure-cleaning/florida/key-biscayne',
      '/thermal-imaging-scan-home-inspection/florida/key-biscayne',
      '/water-tower-cleaning/florida/key-biscayne',
      '/infrastructure-cleaning/florida/key-biscayne',
      '/drone-window-cleaning/florida/golden-beach',
      '/building-facade-cleaning/florida/golden-beach',
      '/building-facade-washing/florida/golden-beach',
      '/driveway-sidewalk-pressure-cleaning/florida/golden-beach',
      '/thermal-imaging-scan-home-inspection/florida/golden-beach',
      '/water-tower-cleaning/florida/golden-beach',
      '/infrastructure-cleaning/florida/golden-beach',
      '/drone-window-cleaning/florida/jupiter',
      '/building-facade-cleaning/florida/jupiter',
      '/building-facade-washing/florida/jupiter',
      '/driveway-sidewalk-pressure-cleaning/florida/jupiter',
      '/thermal-imaging-scan-home-inspection/florida/jupiter',
      '/water-tower-cleaning/florida/jupiter',
      '/infrastructure-cleaning/florida/jupiter',
      '/drone-window-cleaning/florida/boca-raton',
      '/building-facade-cleaning/florida/boca-raton',
      '/building-facade-washing/florida/boca-raton',
      '/driveway-sidewalk-pressure-cleaning/florida/boca-raton',
      '/thermal-imaging-scan-home-inspection/florida/boca-raton',
      '/water-tower-cleaning/florida/boca-raton',
      '/infrastructure-cleaning/florida/boca-raton',
      '/drone-window-cleaning/florida/pinecrest',
      '/building-facade-cleaning/florida/pinecrest',
      '/building-facade-washing/florida/pinecrest',
      '/driveway-sidewalk-pressure-cleaning/florida/pinecrest',
      '/thermal-imaging-scan-home-inspection/florida/pinecrest',
      '/water-tower-cleaning/florida/pinecrest',
      '/infrastructure-cleaning/florida/pinecrest',
      '/paver-cleaning-and-sealing',
      '/residential-window-cleaning/florida',
      '/soft-wash-roof-cleaning/florida',
      '/soft-wash-roof-cleaning/florida/miami-beach',
      '/soft-wash-roof-cleaning/florida/wellington',
      '/soft-wash-roof-cleaning/florida/fort-lauderdale',
      '/soft-wash-roof-cleaning/florida/golden-beach',
      '/soft-wash-roof-cleaning/florida/key-biscayne',
      '/soft-wash-roof-cleaning/florida/boca-raton',
      '/soft-wash-roof-cleaning/florida/jupiter',
      '/soft-wash-roof-cleaning/florida/pinecrest',
      '/soft-wash-roof-cleaning/florida/coral-gables',
      '/soft-wash-roof-cleaning/florida/palm-beach',
      '/roof-cleaning/florida/palm-beach',
      '/roof-cleaning/florida/coral-gables',
      '/roof-cleaning/florida/miami-beach',
      '/roof-cleaning/florida/wellington',
      '/roof-cleaning/florida/fort-lauderdale',
      '/roof-cleaning/florida/golden-beach',
      '/roof-cleaning/florida/boca-raton',
      '/roof-cleaning/florida/jupiter',
      '/roof-cleaning/florida/pinecrest',
      '/roof-cleaning/florida/key-biscayne',
      '/solar-panel-cleaning/florida/coral-gables',
      '/solar-panel-cleaning/florida/wellington',
      '/solar-panel-cleaning/florida/key-biscayne',
      '/solar-panel-cleaning/florida/boca-raton',
      '/solar-panel-cleaning/florida/jupiter',
      '/solar-panel-cleaning/florida/pinecrest',
      '/solar-panel-cleaning/florida/palm-beach',
      '/solar-panel-cleaning/florida/fort-lauderdale',
      '/solar-panel-cleaning/florida/golden-beach',
      '/solar-panel-cleaning/florida/miami-beach',
      '/patios-cleaning/florida/miami-beach',
      '/patios-cleaning/florida/wellington',
      '/patios-cleaning/florida/fort-lauderdale',
      '/patios-cleaning/florida/golden-beach',
      '/patios-cleaning/florida/boca-raton',
      '/patios-cleaning/florida/jupiter',
      '/patios-cleaning/florida/coral-gables',
      '/patios-cleaning/florida/key-biscayne',
      '/patios-cleaning/florida/palm-beach',
      '/paver-cleaning-and-sealing/florida',
      '/paver-cleaning-and-sealing/florida/miami-beach',
      '/paver-cleaning-and-sealing/florida/wellington',
      '/paver-cleaning-and-sealing/florida/fort-lauderdale',
      '/paver-cleaning-and-sealing/florida/golden-beach',
      '/paver-cleaning-and-sealing/florida/key-biscayne',
      '/paver-cleaning-and-sealing/florida/boca-raton',
      '/paver-cleaning-and-sealing/florida/jupiter',
      '/paver-cleaning-and-sealing/florida/pinecrest',
      '/paver-cleaning-and-sealing/florida/coral-gables',
      '/paver-cleaning-and-sealing/florida/palm-beach',
      '/residential-window-cleaning/florida/palm-beach',
      '/residential-window-cleaning/florida/coral-gables',
      '/residential-window-cleaning/florida/pinecrest',
      '/residential-window-cleaning/florida/jupiter',
      '/residential-window-cleaning/florida/boca-raton',
      '/residential-window-cleaning/florida/miami-beach',
      '/residential-window-cleaning/florida/wellington',
      '/residential-window-cleaning/florida/fort-lauderdale',
      '/residential-window-cleaning/florida/golden-beach',
      '/residential-window-cleaning/florida/key-biscayne',
      '/privacy-policy',
      '/terms-of-service',
      // Main Services
      '/services/drone-window-cleaning',
      '/services/residential-window-cleaning',
      '/services/water-towers',
      '/services/roof-cleaning',
      '/services/building-facade-cleaning',
      '/services/infrastructure-cleaning',
      '/services/thermal-scan',
      // SEO & Localized Service Pages
      '/services/drone-window-cleaning-near-me',
      '/services/high-rise-window-cleaning-near-me',
      '/services/commercial-cleaning-deerfield-beach',
      '/services/window-cleaning-miami-beach',
      '/services/facade-cleaning-near-me',
      '/services/soft-wash-near-me',
      '/services/commercial-roof-cleaning-near-me',
      '/services/commercial-window-cleaning',
      '/services/roof-cleaning-near-me',
      '/services/exterior-building-cleaning-near-me',
      '/services/pressure-washing-near-me',
      '/services/facade-cleaning-sunny-isles',
      '/services/roof-cleaning-coral-gables',
      '/services/high-rise-cleaning-brickell',
      '/services/soft-wash-boca-raton',
      // Industries
      '/industries/commercial-real-estate',
      '/industries/hospitality-hotels',
      '/industries/apartments-condos',
      '/industries/solar-farms',
      '/industries/water-towers-tanks',
      // Locations
      '/locations/florida',
      '/locations/miami',
      '/locations/miami-beach',
      '/locations/sunny-isles-beach',
      '/locations/surfside',
      '/locations/key-biscayne',
      '/locations/north-bay-village',
      '/locations/hialeah',
      '/locations/miami-lakes',
      '/locations/miami-springs',
      '/locations/north-miami',
      '/locations/pinecrest',
      '/locations/south-miami'
    ];

    let xml = '<?xml version="1.0" encoding="UTF-8"?>\n';
    xml += '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n';

    // Add static pages
    staticPages.forEach(page => {
      xml += '  <url>\n';
      xml += `    <loc>${baseUrl}${page}</loc>\n`;
      xml += '    <changefreq>weekly</changefreq>\n';
      xml += `    <priority>${page === '' ? '1.0' : '0.8'}</priority>\n`;
      xml += '  </url>\n';
    });

    // Add dynamic blog posts
    posts.forEach(post => {
      if (post.url_slug) {
        const lastMod = post.updated_at || post.created_at;
        xml += '  <url>\n';
        xml += `    <loc>${baseUrl}/blog/${post.url_slug}</loc>\n`;
        if (lastMod) {
          xml += `    <lastmod>${new Date(lastMod).toISOString().split('T')[0]}</lastmod>\n`;
        }
        xml += '    <changefreq>monthly</changefreq>\n';
        xml += '    <priority>0.7</priority>\n';
        xml += '  </url>\n';
      }
    });

    xml += '</urlset>';

    res.setHeader('Content-Type', 'text/xml');
    res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate');
    return res.status(200).send(xml);
  } catch (error) {
    console.error('Sitemap generation error:', error);
    return res.status(500).send('Error generating sitemap');
  }
};
