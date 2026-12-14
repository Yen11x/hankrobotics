const fs = require('fs');
const path = require('path');

const cities = [
  { file: 'miami-beach', name: 'Miami Beach' },
  { file: 'sunny-isles-beach', name: 'Sunny Isles Beach' },
  { file: 'key-biscayne', name: 'Key Biscayne' },
  { file: 'surfside', name: 'Surfside' },
  { file: 'hialeah', name: 'Hialeah' },
  { file: 'north-miami', name: 'North Miami' }
];

cities.forEach(city => {
  const filePath = path.join(__dirname, 'services/commercial-exterior-window-cleaning/florida', `${city.file}.html`);

  let content = fs.readFileSync(filePath, 'utf8');

  // Fix broken hero section
  content = content.replace(
    /<!-- New Hero Section -->\s*<section class="svg-hero-section">\s*Commercial & Exterior Window Cleaning\s*<\/section>/g,
    `<!-- New Hero Section -->
    <section class="svg-hero-section">
      <img src="/images/${city.file}-hero.svg" alt="Commercial & Exterior Window Cleaning Across ${city.name}">
    </section>`
  );

  // Fix broken why section alt text
  content = content.replace(
    /alt="Why [^"]+ Properties Need Specialist Drone Cleaning"/g,
    `alt="Why ${city.name} Properties Need Specialist Commercial Window Cleaning"`
  );

  // Fix broken building types description
  content = content.replace(
    /<h2 class="building-types-title">Types of <span class="buildings-highlight">Buildings<\/span> We<br>Clean Across [^<]+<\/h2>\s*commercial window cleaning/g,
    `<h2 class="building-types-title">Types of <span class="buildings-highlight">Buildings</span> We<br>Clean Across ${city.name}</h2>
        <p class="building-types-description">Hank Robotics serves a wide range of property types across ${city.name}. Our commercial window cleaning technology is adaptable to virtually any building geometry, cladding material, or height:</p>`
  );

  fs.writeFileSync(filePath, content, 'utf8');
  console.log(`✅ Fixed ${city.name}`);
});

console.log('\n🎉 All sections fixed!');
