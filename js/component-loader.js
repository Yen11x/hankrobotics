class FigmaComponentLoader {
  constructor(token, fileId) {
    this.token = token;
    this.fileId = fileId;
    this.baseUrl = 'https://api.figma.com/v1';
    this.components = new Map();
  }

  async fetchFileData() {
    try {
      const response = await fetch(`${this.baseUrl}/files/${this.fileId}`, {
        headers: { 'X-Figma-Token': this.token }
      });
      if (!response.ok) throw new Error(`API Error: ${response.status}`);
      return await response.json();
    } catch (error) {
      console.error('Error fetching file data:', error);
      return null;
    }
  }

  async fetchComponentSets() {
    try {
      const response = await fetch(`${this.baseUrl}/files/${this.fileId}/component_sets`, {
        headers: { 'X-Figma-Token': this.token }
      });
      if (!response.ok) throw new Error(`API Error: ${response.status}`);
      return await response.json();
    } catch (error) {
      console.error('Error fetching component sets:', error);
      return null;
    }
  }

  extractComponents(node, parentPath = '') {
    const path = parentPath ? `${parentPath}/${node.name}` : node.name;
    
    if (node.type === 'COMPONENT' || node.type === 'COMPONENT_SET') {
      this.components.set(node.id, {
        id: node.id,
        name: node.name,
        path: path,
        type: node.type,
        description: node.description || '',
        documentationLinks: node.documentationLinks || []
      });
    }

    if (node.children && Array.isArray(node.children)) {
      node.children.forEach(child => this.extractComponents(child, path));
    }
  }

  async loadAllComponents() {
    const fileData = await this.fetchFileData();
    if (!fileData || !fileData.document) return null;

    this.extractComponents(fileData.document);
    return Array.from(this.components.values());
  }

  getComponentsByType(type) {
    return Array.from(this.components.values()).filter(c => c.type === type);
  }

  getComponentByPath(path) {
    return Array.from(this.components.values()).find(c => c.path === path);
  }

  logComponents() {
    console.log('=== Figma Components ===');
    this.components.forEach((component, id) => {
      console.log(`${component.name} (${component.type})`);
      console.log(`  Path: ${component.path}`);
      console.log(`  ID: ${id}`);
    });
  }
}

class ComponentRegistry {
  constructor() {
    this.registry = new Map();
  }

  register(name, selector, config = {}) {
    this.registry.set(name, { selector, config, elements: [] });
  }

  findElements() {
    this.registry.forEach((entry, name) => {
      const elements = document.querySelectorAll(entry.selector);
      entry.elements = Array.from(elements);
      console.log(`Found ${elements.length} instances of ${name}`);
    });
  }

  updateComponent(name, updateFn) {
    const entry = this.registry.get(name);
    if (!entry) return;
    entry.elements.forEach(updateFn);
  }

  enhanceAll() {
    this.findElements();
    this.enhanceComponents();
  }

  enhanceComponents() {
    const components = {
      'IndustryCard': this.enhanceIndustryCard.bind(this),
      'BenefitCard': this.enhanceBenefitCard.bind(this),
      'ProcessStep': this.enhanceProcessStep.bind(this),
      'HeroSection': this.enhanceHeroSection.bind(this)
    };

    Object.entries(components).forEach(([name, fn]) => {
      const entry = this.registry.get(name);
      if (entry) entry.elements.forEach(fn);
    });
  }

  enhanceIndustryCard(element) {
    element.style.cursor = 'pointer';
    element.addEventListener('mouseenter', function() {
      this.style.transform = 'translateY(-12px)';
    });
    element.addEventListener('mouseleave', function() {
      this.style.transform = 'translateY(0)';
    });
  }

  enhanceBenefitCard(element) {
    element.addEventListener('mouseenter', function() {
      this.style.transform = 'translateY(-8px)';
      this.style.boxShadow = '0 15px 40px rgba(255,255,0,0.3)';
    });
    element.addEventListener('mouseleave', function() {
      this.style.transform = 'translateY(0)';
      this.style.boxShadow = '0 10px 30px rgba(255,255,0,0.2)';
    });
  }

  enhanceProcessStep(element) {
    const stepNum = element.getAttribute('data-step');
    if (stepNum) {
      element.style.opacity = '0.8';
      element.addEventListener('mouseenter', function() {
        this.style.opacity = '1';
      });
      element.addEventListener('mouseleave', function() {
        this.style.opacity = '0.8';
      });
    }
  }

  enhanceHeroSection(element) {
    element.style.animation = 'fadeInDown 0.8s ease-out';
  }
}

const registry = new ComponentRegistry();
registry.register('IndustryCard', '[data-figma-component="IndustryCard"]');
registry.register('BenefitCard', '[data-figma-component="BenefitCard"]');
registry.register('ProcessStep', '[data-figma-component="ProcessStep"]');
registry.register('HeroSection', '[data-figma-component="HeroSection"]');

document.addEventListener('DOMContentLoaded', function() {
  registry.enhanceAll();
  console.log('✓ Figma components enhanced');
});

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { FigmaComponentLoader, ComponentRegistry };
}
