// Web Platform Baseline Scanner - Content Script
class BaselineFeatureScanner {
  constructor() {
    this.detectedFeatures = new Set();
    this.cssFeatures = new Map();
    this.jsFeatures = new Map();
    this.htmlFeatures = new Map();
  }

  // Scan CSS features
  scanCSSFeatures() {
    const sheets = document.styleSheets;
    const cssFeatures = new Set();

    // Common CSS features to check against Baseline
    const baselineCSS = {
      'css-grid': ['display: grid', 'grid-template', 'grid-area'],
      'css-flexbox': ['display: flex', 'flex-direction', 'justify-content'],
      'css-custom-properties': ['--', 'var('],
      'css-container-queries': ['@container', 'container-type'],
      'css-cascade-layers': ['@layer'],
      'css-nesting': ['&'],
      'css-subgrid': ['subgrid'],
      'css-has': [':has('],
      'css-color-level-4': ['oklch(', 'oklab(', 'color-mix('],
      'css-logical-properties': ['margin-inline', 'padding-block', 'inset-inline']
    };

    try {
      for (let sheet of sheets) {
        try {
          const rules = sheet.cssRules || sheet.rules;
          for (let rule of rules) {
            const cssText = rule.cssText.toLowerCase();
            
            // Check for each baseline CSS feature
            Object.entries(baselineCSS).forEach(([feature, patterns]) => {
              patterns.forEach(pattern => {
                if (cssText.includes(pattern.toLowerCase())) {
                  cssFeatures.add(feature);
                  this.cssFeatures.set(feature, {
                    type: 'css',
                    detected: true,
                    context: rule.selectorText || 'stylesheet'
                  });
                }
              });
            });
          }
        } catch (e) {
          // Skip external stylesheets that can't be accessed
          console.log('Skipping inaccessible stylesheet:', e.message);
        }
      }
    } catch (e) {
      console.error('CSS scanning error:', e);
    }

    return cssFeatures;
  }

  // Scan JavaScript API features
  scanJSFeatures() {
    const jsFeatures = new Set();
    
    const baselineJS = {
      'web-components': ['customElements', 'attachShadow'],
      'intersection-observer': ['IntersectionObserver'],
      'resize-observer': ['ResizeObserver'],
      'mutation-observer': ['MutationObserver'],
      'fetch-api': ['fetch'],
      'promises': ['Promise'],
      'async-await': ['async', 'await'],
      'modules': ['import', 'export'],
      'service-workers': ['serviceWorker'],
      'web-workers': ['Worker'],
      'indexeddb': ['indexedDB'],
      'web-storage': ['localStorage', 'sessionStorage'],
      'geolocation': ['geolocation'],
      'media-queries': ['matchMedia'],
      'history-api': ['pushState', 'replaceState']
    };

    // Check for APIs in global scope
    Object.entries(baselineJS).forEach(([feature, apis]) => {
      apis.forEach(api => {
        try {
          if (api in window || (window[api] !== undefined)) {
            jsFeatures.add(feature);
            this.jsFeatures.set(feature, {
              type: 'javascript',
              detected: true,
              api: api
            });
          }
        } catch (e) {
          // API check failed
        }
      });
    });

    // Scan inline scripts for modern syntax
    const scripts = document.querySelectorAll('script');
    scripts.forEach(script => {
      if (script.textContent) {
        const content = script.textContent;
        
        if (/\basync\s+function|\bawait\b/.test(content)) {
          jsFeatures.add('async-await');
        }
        if (/\bimport\b|\bexport\b/.test(content)) {
          jsFeatures.add('modules');
        }
        if (/=>\s*{|=>\s*\w/.test(content)) {
          jsFeatures.add('arrow-functions');
        }
        if (/\bconst\b|\blet\b/.test(content)) {
          jsFeatures.add('block-scoping');
        }
      }
    });

    return jsFeatures;
  }

  // Scan HTML features
  scanHTMLFeatures() {
    const htmlFeatures = new Set();
    
    const baselineHTML = {
      'html5-semantic': ['header', 'nav', 'main', 'section', 'article', 'aside', 'footer'],
      'html5-form-validation': ['input[required]', 'input[pattern]', 'input[type="email"]'],
      'html5-media': ['video', 'audio', 'source'],
      'html5-canvas': ['canvas'],
      'html-details': ['details', 'summary'],
      'html-dialog': ['dialog'],
      'web-components': ['custom elements with hyphens']
    };

    Object.entries(baselineHTML).forEach(([feature, selectors]) => {
      if (feature === 'web-components') {
        // Check for custom elements (tags with hyphens)
        const customElements = document.querySelectorAll('*');
        for (let el of customElements) {
          if (el.tagName.includes('-')) {
            htmlFeatures.add(feature);
            this.htmlFeatures.set(feature, {
              type: 'html',
              detected: true,
              element: el.tagName.toLowerCase()
            });
            break;
          }
        }
      } else {
        selectors.forEach(selector => {
          if (document.querySelector(selector)) {
            htmlFeatures.add(feature);
            this.htmlFeatures.set(feature, {
              type: 'html',
              detected: true,
              element: selector
            });
          }
        });
      }
    });

    return htmlFeatures;
  }

  // Main scan function
  async scan() {
    console.log('Starting Baseline feature scan...');
    
    const cssFeatures = this.scanCSSFeatures();
    const jsFeatures = this.scanJSFeatures();
    const htmlFeatures = this.scanHTMLFeatures();

    // Combine all detected features
    const allFeatures = new Set([...cssFeatures, ...jsFeatures, ...htmlFeatures]);
    
    const results = {
      url: window.location.href,
      timestamp: new Date().toISOString(),
      totalFeatures: allFeatures.size,
      features: {
        css: Object.fromEntries(this.cssFeatures),
        javascript: Object.fromEntries(this.jsFeatures),
        html: Object.fromEntries(this.htmlFeatures)
      }
    };

    // Store results for popup
    chrome.storage.local.set({ 
      [`scan_${Date.now()}`]: results 
    });

    // Send to background script for API calls
    chrome.runtime.sendMessage({
      type: 'SCAN_COMPLETE',
      features: Array.from(allFeatures),
      results: results
    });

    console.log('Baseline scan complete:', results);
    return results;
  }
}

// Initialize scanner
const scanner = new BaselineFeatureScanner();

// Listen for scan requests
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'START_SCAN') {
    scanner.scan().then(results => {
      sendResponse(results);
    }).catch(error => {
      sendResponse({ error: error.message });
    });
    return true; // Keep message channel open for async response
  }
});

// Auto-scan on page load
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    setTimeout(() => scanner.scan(), 1000);
  });
} else {
  setTimeout(() => scanner.scan(), 1000);
}