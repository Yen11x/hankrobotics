const fs = require('fs');
const pdf = require('pdf-parse');
const https = require('https');
const http = require('http');

const url = process.argv[2];

if (!url) {
  console.error('Please provide a URL as an argument');
  console.error('Usage: node fetch-pdf-from-url.js <url>');
  process.exit(1);
}

console.log(`Fetching PDF from: ${url}`);

// Download PDF from URL
const downloadPDF = (url, dest) => {
  return new Promise((resolve, reject) => {
    const file = fs.createWriteStream(dest);
    const protocol = url.startsWith('https') ? https : http;

    protocol.get(url, (response) => {
      // Handle redirects
      if (response.statusCode === 301 || response.statusCode === 302) {
        return downloadPDF(response.headers.location, dest).then(resolve).catch(reject);
      }

      response.pipe(file);
      file.on('finish', () => {
        file.close();
        resolve(dest);
      });
    }).on('error', (err) => {
      fs.unlink(dest, () => { });
      reject(err);
    });
  });
};

// Main execution
(async () => {
  try {
    const pdfPath = './downloaded-document.pdf';

    // Download the PDF
    await downloadPDF(url, pdfPath);
    console.log('PDF downloaded successfully!');

    // Read and parse PDF
    const dataBuffer = fs.readFileSync(pdfPath);
    const data = await pdf(dataBuffer);

    console.log('\n=== PDF Content ===\n');
    console.log(data.text);
    console.log('\n=== PDF Info ===');
    console.log(`Pages: ${data.numpages}`);

    // Save to text file
    const outputPath = './downloaded-document.txt';
    fs.writeFileSync(outputPath, data.text);
    console.log(`\nContent saved to: ${outputPath}`);

  } catch (error) {
    console.error('Error:', error.message);
    process.exit(1);
  }
})();
