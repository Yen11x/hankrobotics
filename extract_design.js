const fs = require('fs');
const token = 'figd_V7G9IoXkCRVT0lhFYb30sD5I10s0LOiVHgITCnaC';
const fileId = 'IrzTqEYSQpKrcH5EFVRIkB';

async function extractDesign() {
  const res = await fetch(`https://api.figma.com/v1/files/${fileId}`, {
    headers: { 'x-figma-token': token }
  });
  const data = await res.json();
  
  function extractElements(children, depth = 0) {
    const results = [];
    if (!children) return results;
    
    for (const child of children) {
      const indent = '  '.repeat(depth);
      const el = {
        name: child.name,
        type: child.type,
      };
      
      if (child.characters) {
        el.text = child.characters;
      }
      if (child.fills && child.fills.length > 0) {
        el.fills = child.fills.filter(f => f.type === 'SOLID').map(f => ({
          r: Math.round(f.color.r * 255),
          g: Math.round(f.color.g * 255),
          b: Math.round(f.color.b * 255),
          a: f.opacity || 1
        }));
      }
      if (child.absoluteBoundingBox) {
        el.bounds = child.absoluteBoundingBox;
      }
      if (child.style) {
        el.fontSize = child.style.fontSize;
        el.fontWeight = child.style.fontWeight;
        el.textAlign = child.style.textAlign;
      }
      
      results.push(el);
      
      if (child.children && child.type !== 'TEXT') {
        results.push(...extractElements(child.children, depth + 1));
      }
    }
    return results;
  }
  
  const frame = data.document.children[0].children[0];
  const elements = extractElements(frame.children);
  
  console.log(JSON.stringify(elements, null, 2));
}

extractDesign();
