const fs = require('fs');
const pdf = require('pdf-parse');

// Get PDF file path from command line argument
const pdfPath = process.argv[2];

if (!pdfPath) {
  console.error('Please provide a PDF file path as an argument');
  console.error('Usage: node read-pdf.js <path-to-pdf>');
  process.exit(1);
}

// Check if file exists
if (!fs.existsSync(pdfPath)) {
  console.error(`File not found: ${pdfPath}`);
  process.exit(1);
}

// Read and parse PDF
const dataBuffer = fs.readFileSync(pdfPath);

pdf(dataBuffer).then(function (data) {
  console.log('=== PDF Content ===\n');
  console.log(data.text);
  console.log('\n=== PDF Info ===');
  console.log(`Pages: ${data.numpages}`);

  // Optionally save to a text file
  const outputPath = pdfPath.replace('.pdf', '.txt');
  fs.writeFileSync(outputPath, data.text);
  console.log(`\nContent saved to: ${outputPath}`);
}).catch(function (error) {
  console.error('Error reading PDF:', error);
});
