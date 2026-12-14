const fs = require('fs');

const data = JSON.parse(fs.readFileSync('./figma_data.json', 'utf-8'));

const frame = data.document.children[0].children[0].children[0];

let sections = [];
let currentSection = null;

function parseNode(node) {
  if (node.type === 'TEXT' && node.characters) {
    return {
      type: 'text',
      content: node.characters,
      style: node.style,
      fills: node.fills
    };
  }
  
  if ((node.type === 'FRAME' || node.type === 'GROUP') && node.name) {
    const section = {
      name: node.name,
      children: []
    };
    
    if (node.children) {
      node.children.forEach(child => {
        const parsed = parseNode(child);
        if (parsed) section.children.push(parsed);
      });
    }
    
    return section;
  }
  
  return null;
}

function extractAll(node) {
  if (node.children) {
    node.children.forEach(child => {
      const parsed = parseNode(child);
      if (parsed) sections.push(parsed);
    });
  }
}

extractAll(frame);

console.log(JSON.stringify(sections, null, 2));
