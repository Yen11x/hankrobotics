const FIGMA_FILE_ID = 'IrzTqEYSQpKrcH5EFVRIkB';
const FIGMA_TOKEN = 'figd_V7G9IoXkCRVT0lhFYb30sD5I10s0LOiVHgITCnaC';

async function fetchFigmaDesign() {
  try {
    console.log('Fetching Figma design...');
    const response = await fetch(
      `https://api.figma.com/v1/files/${FIGMA_FILE_ID}`,
      {
        headers: {
          'X-Figma-Token': FIGMA_TOKEN
        }
      }
    );

    if (!response.ok) {
      throw new Error(`Figma API error: ${response.status}`);
    }

    const data = await response.json();
    console.log('Figma design data:', data);
    return data;
  } catch (error) {
    console.error('Error fetching Figma design:', error);
  }
}

async function extractComponents(fileData) {
  try {
    const components = [];
    const document = fileData.document;

    function traverseNodes(node, path = '') {
      if (node.type === 'COMPONENT') {
        components.push({
          id: node.id,
          name: node.name,
          path: path + '/' + node.name,
          type: node.type,
          children: node.children || []
        });
      }

      if (node.children) {
        node.children.forEach((child) => {
          traverseNodes(child, path + '/' + node.name);
        });
      }
    }

    if (document.children) {
      document.children.forEach((child) => {
        traverseNodes(child);
      });
    }

    console.log('Extracted components:', components);
    return components;
  } catch (error) {
    console.error('Error extracting components:', error);
  }
}

async function syncDesignToPage() {
  try {
    const figmaData = await fetchFigmaDesign();
    if (!figmaData) return;

    const components = await extractComponents(figmaData);
    
    console.log('Design sync completed');
    console.log('Total components found:', components.length);
    
    return {
      fileData: figmaData,
      components: components
    };
  } catch (error) {
    console.error('Error syncing design:', error);
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { fetchFigmaDesign, extractComponents, syncDesignToPage };
}
