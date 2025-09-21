// Popup script for Web Platform Baseline Scanner

class PopupController {
  constructor() {
    this.scanButton = document.getElementById('scanButton');
    this.loadingDiv = document.getElementById('loading');
    this.resultsDiv = document.getElementById('results');
    this.emptyStateDiv = document.getElementById('emptyState');
    this.featureList = document.getElementById('featureList');
    
    this.totalFeaturesEl = document.getElementById('totalFeatures');
    this.widelyAvailableEl = document.getElementById('widelyAvailable');
    this.newlyAvailableEl = document.getElementById('newlyAvailable');

    this.init();
  }

  init() {
    // Bind event listeners
    this.scanButton.addEventListener('click', () => this.startScan());
    
    // Load existing scan results
    this.loadLatestScan();
  }

  async loadLatestScan() {
    try {
      const result = await chrome.storage.local.get(['latest_scan']);
      if (result.latest_scan) {
        this.displayResults(result.latest_scan);
      }
    } catch (error) {
      console.error('Failed to load latest scan:', error);
    }
  }

  async startScan() {
    this.showLoading();
    
    try {
      // Get current active tab
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      
      // Send message to content script
      const response = await chrome.tabs.sendMessage(tab.id, { type: 'START_SCAN' });
      
      if (response.error) {
        throw new Error(response.error);
      }

      // Wait a bit for background script to process baseline data
      setTimeout(() => this.loadLatestScan(), 2000);
      
    } catch (error) {
      console.error('Scan failed:', error);
      this.showError('Failed to scan page. Please try again.');
    }
  }

  showLoading() {
    this.scanButton.disabled = true;
    this.scanButton.textContent = 'Scanning...';
    this.loadingDiv.style.display = 'block';
    this.resultsDiv.style.display = 'none';
    this.emptyStateDiv.style.display = 'none';
  }

  hideLoading() {
    this.scanButton.disabled = false;
    this.scanButton.textContent = 'Scan Current Page';
    this.loadingDiv.style.display = 'none';
  }

  displayResults(scanData) {
    this.hideLoading();
    
    const features = scanData.features || {};
    const baselineStatus = scanData.baselineStatus || {};
    
    // Combine all features
    const allFeatures = {};
    Object.values(features).forEach(typeFeatures => {
      Object.assign(allFeatures, typeFeatures);
    });

    const featureKeys = Object.keys(allFeatures);
    
    if (featureKeys.length === 0) {
      this.emptyStateDiv.style.display = 'block';
      this.resultsDiv.style.display = 'none';
      return;
    }

    // Calculate statistics
    let widelyAvailable = 0;
    let newlyAvailable = 0;
    
    featureKeys.forEach(key => {
      const status = baselineStatus[key];
      if (status && status.baseline === 'widely_available') {
        widelyAvailable++;
      } else if (status && status.baseline === 'newly_available') {
        newlyAvailable++;
      }
    });

    // Update summary
    this.totalFeaturesEl.textContent = featureKeys.length;
    this.widelyAvailableEl.textContent = widelyAvailable;
    this.newlyAvailableEl.textContent = newlyAvailable;

    // Clear and populate feature list
    this.featureList.innerHTML = '';
    
    featureKeys.forEach(featureKey => {
      const feature = allFeatures[featureKey];
      const baseline = baselineStatus[featureKey];
      const featureEl = this.createFeatureElement(featureKey, feature, baseline);
      this.featureList.appendChild(featureEl);
    });

    this.emptyStateDiv.style.display = 'none';
    this.resultsDiv.style.display = 'block';
  }

  createFeatureElement(key, feature, baselineData) {
    const div = document.createElement('div');
    div.className = 'feature-item';
    
    const baselineStatus = baselineData ? baselineData.baseline : 'limited_availability';
    div.classList.add(baselineStatus.replace('_', '-'));

    const featureName = this.formatFeatureName(key);
    const featureType = feature.type || 'unknown';
    
    let supportInfo = '';
    if (baselineData && baselineData.support) {
      const browsers = Object.entries(baselineData.support)
        .map(([browser, version]) => `${browser} ${version}+`)
        .join(', ');
      supportInfo = `<div class="feature-status">Support: ${browsers}</div>`;
    }

    let baselineBadge = '';
    if (baselineStatus === 'widely_available') {
      baselineBadge = '<span class="baseline-badge widely-available">✅ Baseline</span>';
    } else if (baselineStatus === 'newly_available') {
      baselineBadge = '<span class="baseline-badge newly-available">🆕 New</span>';
    } else {
      baselineBadge = '<span class="baseline-badge limited-availability">⚠️ Limited</span>';
    }

    // Create feature links
    let featureLinks = '';
    if (baselineData && baselineData.urls) {
      const links = [];
      
      if (baselineData.urls.baseline) {
        links.push(`<a href="${baselineData.urls.baseline}" target="_blank" class="feature-link baseline" title="Web Platform Dashboard">Baseline</a>`);
      }
      
      if (baselineData.urls.mdn) {
        links.push(`<a href="${baselineData.urls.mdn}" target="_blank" class="feature-link mdn" title="MDN Documentation">MDN</a>`);
      }
      
      if (baselineData.urls.canIUse) {
        links.push(`<a href="${baselineData.urls.canIUse}" target="_blank" class="feature-link caniuse" title="Can I Use">Can I Use</a>`);
      }
      
      if (links.length > 0) {
        featureLinks = `<div class="feature-links">${links.join('')}</div>`;
      }
    }

    div.innerHTML = `
      <div class="feature-name">${featureName}</div>
      <span class="feature-type">${featureType.toUpperCase()}</span>
      ${supportInfo}
      ${baselineBadge}
      ${featureLinks}
    `;

    // Add click handlers for links
    div.addEventListener('click', (e) => {
      if (e.target.classList.contains('feature-link')) {
        e.preventDefault();
        chrome.tabs.create({ url: e.target.href });
      }
    });

    return div;
  }

  formatFeatureName(key) {
    return key
      .replace(/-/g, ' ')
      .replace(/\b\w/g, l => l.toUpperCase());
  }

  showError(message) {
    this.hideLoading();
    this.emptyStateDiv.innerHTML = `<p style="color: #dc3545;">${message}</p>`;
    this.emptyStateDiv.style.display = 'block';
    this.resultsDiv.style.display = 'none';
  }
}

// Initialize popup when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
  new PopupController();
});