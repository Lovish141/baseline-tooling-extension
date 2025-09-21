// Background script for Web Platform Baseline Scanner

class BaselineAPI {
  constructor() {
    this.baseURL = 'https://api.webstatus.dev/v1/features?q=';
    this.cache = new Map();
  }

  // Fetch baseline status for a feature
  async getBaselineStatus(featureId) {
    if (this.cache.has(featureId)) {
      return this.cache.get(featureId);
    }

    try {
      const response = await fetch(`${this.baseURL}${featureId}`);
      if (response.ok) {
        const data = await response.json();
        // Add URLs to API response
        data.urls = this.generateFeatureURLs(featureId);
        this.cache.set(featureId, data);
        return data;
      } else {
        console.warn(`API returned ${response.status} for feature ${featureId}`);
      }
    } catch (error) {
      console.error(`Failed to fetch baseline status for ${featureId}:`, error);
    }

    // Return basic structure with URLs if API fails
    const fallbackData = {
      baseline: 'unknown',
      baseline_date: null,
      support: {},
      urls: this.generateFeatureURLs(featureId),
      error: 'API unavailable'
    };
    
    return fallbackData;
  }

  // Generate feature URLs
  generateFeatureURLs(featureId) {
    const baselineUrl = `https://web-platform-dx.github.io/web-features/${featureId}/`;
    const mdnUrl = this.getMDNUrl(featureId);
    const canIUseUrl = this.getCanIUseUrl(featureId);
    
    return {
      baseline: baselineUrl,
      mdn: mdnUrl,
      canIUse: canIUseUrl
    };
  }

  // Get MDN documentation URL
  getMDNUrl(featureId) {
    const mdnMappings = {
      'css-grid': 'https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_grid_layout',
      'css-flexbox': 'https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_flexible_box_layout',
      'css-custom-properties': 'https://developer.mozilla.org/en-US/docs/Web/CSS/Using_CSS_custom_properties',
      'css-container-queries': 'https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_containment/Container_queries',
      'css-cascade-layers': 'https://developer.mozilla.org/en-US/docs/Web/CSS/@layer',
      'css-nesting': 'https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_nesting',
      'css-has': 'https://developer.mozilla.org/en-US/docs/Web/CSS/:has',
      'css-color-level-4': 'https://developer.mozilla.org/en-US/docs/Web/CSS/color_value',
      'css-logical-properties': 'https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_logical_properties_and_values',
      'web-components': 'https://developer.mozilla.org/en-US/docs/Web/API/Web_components',
      'intersection-observer': 'https://developer.mozilla.org/en-US/docs/Web/API/Intersection_Observer_API',
      'resize-observer': 'https://developer.mozilla.org/en-US/docs/Web/API/ResizeObserver',
      'mutation-observer': 'https://developer.mozilla.org/en-US/docs/Web/API/MutationObserver',
      'fetch-api': 'https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API',
      'promises': 'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise',
      'async-await': 'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Statements/async_function',
      'service-workers': 'https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API',
      'indexeddb': 'https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API',
      'geolocation': 'https://developer.mozilla.org/en-US/docs/Web/API/Geolocation_API',
      'html5-semantic': 'https://developer.mozilla.org/en-US/docs/Web/HTML/Element',
      'html5-form-validation': 'https://developer.mozilla.org/en-US/docs/Web/HTML/Constraint_validation',
      'html-dialog': 'https://developer.mozilla.org/en-US/docs/Web/HTML/Element/dialog',
      'html-details': 'https://developer.mozilla.org/en-US/docs/Web/HTML/Element/details'
    };
    
    return mdnMappings[featureId] || `https://developer.mozilla.org/en-US/search?q=${encodeURIComponent(featureId)}`;
  }

  // Get Can I Use URL
  getCanIUseUrl(featureId) {
    // const canIUseMappings = {
    //   'css-grid': 'css-grid',
    //   'css-flexbox': 'flexbox',
    //   'css-custom-properties': 'css-variables',
    //   'css-container-queries': 'css-container-queries',
    //   'css-cascade-layers': 'css-cascade-layers',
    //   'css-nesting': 'css-nesting',
    //   'css-has': 'css-has',
    //   'css-color-level-4': 'css-color-function',
    //   'web-components': 'custom-elementsv1',
    //   'intersection-observer': 'intersectionobserver',
    //   'resize-observer': 'resizeobserver',
    //   'fetch-api': 'fetch',
    //   'promises': 'promises',
    //   'service-workers': 'serviceworkers',
    //   'indexeddb': 'indexeddb',
    //   'geolocation': 'geolocation',
    //   'html-dialog': 'dialog',
    //   'html-details': 'details'
    // };
    
    // const canIUseId = canIUseMappings[featureId] || featureId.replace(/-/g, '');
    return `https://caniuse.com/?search=${featureId}`;
  }

  // Batch fetch baseline statuses
  async getBatchBaselineStatus(features) {
    const results = {};
    
    for (const feature of features) {
      results[feature] = await this.getBaselineStatus(feature);
    }

    return results;
  }
}

const baselineAPI = new BaselineAPI();

// Handle messages from content script
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'SCAN_COMPLETE') {
    // Fetch baseline status for detected features
    baselineAPI.getBatchBaselineStatus(message.features)
      .then(baselineData => {
        // Store enhanced results
        const enhancedResults = {
          ...message.results,
          baselineStatus: baselineData
        };

        chrome.storage.local.set({
          'latest_scan': enhancedResults,
          [`scan_${sender.tab.id}`]: enhancedResults
        });

        // Update badge with feature count
        chrome.action.setBadgeText({
          text: message.features.length.toString(),
          tabId: sender.tab.id
        });

        chrome.action.setBadgeBackgroundColor({
          color: '#4285f4',
          tabId: sender.tab.id
        });
      })
      .catch(error => {
        console.error('Failed to fetch baseline data:', error);
      });
  }

  return true;
});

// Handle extension icon click
chrome.action.onClicked.addListener((tab) => {
  // Send message to content script to start scan
  chrome.tabs.sendMessage(tab.id, { type: 'START_SCAN' });
});

// Clear badge when tab is closed
chrome.tabs.onRemoved.addListener((tabId) => {
  chrome.storage.local.remove(`scan_${tabId}`);
});

// Initialize extension
chrome.runtime.onInstalled.addListener(() => {
  console.log('Web Platform Baseline Scanner installed');
});