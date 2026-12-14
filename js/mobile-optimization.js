/**
 * Mobile Optimization Script
 * Improves performance and UX on mobile devices
 */

(function() {
  'use strict';

  // Disable zoom pinch on specific elements to prevent double-tap zoom
  function preventZoomOnInputs() {
    const inputs = document.querySelectorAll('input, select, textarea, button');
    inputs.forEach(input => {
      input.addEventListener('touchstart', function() {
        const viewport = document.querySelector('meta[name="viewport"]');
        if (viewport) {
          viewport.setAttribute('content', 'width=device-width, initial-scale=1, user-scalable=0');
        }
      });
      input.addEventListener('touchend', function() {
        const viewport = document.querySelector('meta[name="viewport"]');
        if (viewport) {
          viewport.setAttribute('content', 'width=device-width, initial-scale=1');
        }
      });
    });
  }

  // Enable native lazy loading for all images
  function enableLazyLoading() {
    const images = document.querySelectorAll('img:not([loading])');
    if (images.length === 0) return;
    
    // Batch layout reads
    const updates = [];
    const viewportHeight = window.innerHeight;
    
    images.forEach(img => {
      const rect = img.getBoundingClientRect();
      if (rect.top > viewportHeight * 1.5) {
        updates.push(img);
      }
    });
    
    // Batch DOM writes
    if (updates.length > 0) {
      requestAnimationFrame(() => {
        updates.forEach(img => {
          img.setAttribute('loading', 'lazy');
          if (!img.hasAttribute('decoding')) {
            img.setAttribute('decoding', 'async');
          }
        });
      });
    }
  }

  // Defer non-critical CSS
  function deferNonCriticalCSS() {
    const stylesheets = document.querySelectorAll('link[rel="stylesheet"]:not([media="print"])');
    stylesheets.forEach(stylesheet => {
      // Skip critical stylesheets
      if (!stylesheet.href.includes('normalize') && !stylesheet.href.includes('webflow.css')) {
        stylesheet.addEventListener('load', function() {
          this.media = 'all';
        });
        stylesheet.media = 'print';
      }
    });
  }

  // Optimize images for mobile
  function optimizeImagesForMobile() {
    if (window.innerWidth <= 768) {
      const images = document.querySelectorAll('img');
      images.forEach(img => {
        // Add responsive image attributes
        if (!img.hasAttribute('srcset')) {
          img.setAttribute('sizes', '(max-width: 480px) 100vw, (max-width: 768px) 95vw, (max-width: 1200px) 50vw, 33vw');
        }
      });
    }
  }

  // Preload critical resources
  function preloadCriticalResources() {
    const criticalImages = document.querySelectorAll('img[class*="hero"], img[class*="banner"], img[class*="featured"]');
    let count = 0;
    criticalImages.forEach(img => {
      if (img.src && count < 3) {
        const link = document.createElement('link');
        link.rel = 'preload';
        link.as = 'image';
        link.href = img.src;
        document.head.appendChild(link);
        count++;
      }
    });
  }

  // Reduce animation on mobile and respect prefers-reduced-motion
  function reduceAnimationOnMobile() {
    const isMobile = window.innerWidth <= 768;
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    
    if (isMobile || prefersReduced) {
      const style = document.createElement('style');
      style.textContent = `
        * {
          animation-duration: ${prefersReduced ? '0.01s' : '0.2s'} !important;
          transition-duration: ${prefersReduced ? '0.01s' : '0.2s'} !important;
        }
      `;
      document.head.appendChild(style);
    }
  }

  // Improve touch targets on buttons
  function improveTouchTargets() {
    const buttons = document.querySelectorAll('button, a[class*="button"], a[class*="btn"]');
    if (buttons.length === 0) return;
    
    // Batch layout reads
    const updates = [];
    buttons.forEach(button => {
      const style = window.getComputedStyle(button);
      const height = parseInt(style.height);
      const width = parseInt(style.width);
      
      if (height < 44 || width < 44) {
        updates.push({ button, height, width });
      }
    });
    
    // Batch DOM writes
    if (updates.length > 0) {
      requestAnimationFrame(() => {
        updates.forEach(({ button, height, width }) => {
          if (height < 44) button.style.minHeight = '44px';
          if (width < 44) button.style.minWidth = '44px';
          button.style.padding = 'max(10px, (44px - 1em) / 2) max(12px, (44px - 1em) / 2)';
        });
      });
    }
  }

  // Optimize text rendering
  function optimizeTextRendering() {
    const html = document.documentElement;
    html.style.webkitFontSmoothing = 'antialiased';
    html.style.webkitTextSizeAdjust = '100%';
  }

  // Add touch event listener for better feedback
  function addTouchFeedback() {
    document.addEventListener('touchstart', function(e) {
      if (e.target.tagName === 'A' || e.target.classList.contains('button') || e.target.tagName === 'BUTTON') {
        e.target.style.opacity = '0.8';
      }
    }, false);
    
    document.addEventListener('touchend', function(e) {
      if (e.target.tagName === 'A' || e.target.classList.contains('button') || e.target.tagName === 'BUTTON') {
        e.target.style.opacity = '1';
      }
    }, false);
  }

  // Initialize optimizations when DOM is ready
  function init() {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', run);
    } else {
      run();
    }
  }

  function run() {
    enableLazyLoading();
    optimizeImagesForMobile();
    // deferNonCriticalCSS(); // Disabled as it causes "blank page" issues on some browsers/connections
    preloadCriticalResources();
    // reduceAnimationOnMobile(); // Potential cause of interaction failures
    improveTouchTargets();
    optimizeTextRendering();
    addTouchFeedback();
    preventZoomOnInputs();

    // Re-run on image loads to handle dynamically added images
    window.addEventListener('load', function() {
      enableLazyLoading();
      improveTouchTargets();
    });

    // Handle dynamic content
    const observer = new MutationObserver(function(mutations) {
      mutations.forEach(function(mutation) {
        if (mutation.addedNodes.length) {
          enableLazyLoading();
        }
      });
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true
    });
  }

  // Run initialization
  init();
})();