import { chromium, firefox, webkit } from 'playwright';

// For Microsoft Edge support, we'll use chromium with Edge-specific options
// The msedge-server image provides Edge browser through the chromium API

/**
 * PlaywrightServerClient - Service for connecting to remote Playwright server
 * Based on JacobLinCool/playwright-docker implementation
 */
class PlaywrightServerClient {
  constructor() {
    this.serverUrl = process.env.PLAYWRIGHT_SERVER_URL || 'ws://localhost:53333/playwright';
    this.browser = null;
    this.contexts = new Map();
    this.pages = new Map();
    this.isConnected = false;
  }

  /**
   * Connect to the remote Playwright server
   * @param {string} browserType - 'chromium', 'firefox', 'webkit', or 'msedge'
   * @returns {Promise<Browser>}
   */
  async connect(browserType = 'msedge') {
    try {
      let browserInstance;
      
      switch (browserType.toLowerCase()) {
        case 'firefox':
          browserInstance = firefox;
          break;
        case 'webkit':
          browserInstance = webkit;
          break;
        case 'msedge':
        case 'edge':
          // Microsoft Edge uses chromium API with Edge-specific configuration
          browserInstance = chromium;
          break;
        case 'chromium':
        default:
          browserInstance = chromium;
          break;
      }

      console.log(`Connecting to Playwright server at ${this.serverUrl} with ${browserType}`);
      
      // For Edge server, we connect using chromium API since Edge is Chromium-based
      this.browser = await browserInstance.connect(this.serverUrl);
      this.isConnected = true;
      
      console.log('Successfully connected to Playwright server');
      return this.browser;
    } catch (error) {
      console.error('Failed to connect to Playwright server:', error);
      this.isConnected = false;
      throw new Error(`Failed to connect to Playwright server: ${error.message}`);
    }
  }

  /**
   * Create a new browser context
   * @param {Object} options - Context options
   * @returns {Promise<BrowserContext>}
   */
  async createContext(options = {}) {
    if (!this.browser) {
      await this.connect();
    }

    const contextId = `context_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    const context = await this.browser.newContext(options);
    
    this.contexts.set(contextId, context);
    
    // Handle context close event
    context.on('close', () => {
      this.contexts.delete(contextId);
    });

    return { context, contextId };
  }

  /**
   * Create a new page in a context
   * @param {string} contextId - Context identifier
   * @returns {Promise<Page>}
   */
  async createPage(contextId) {
    const context = this.contexts.get(contextId);
    if (!context) {
      throw new Error(`Context ${contextId} not found`);
    }

    const pageId = `page_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    const page = await context.newPage();
    
    this.pages.set(pageId, { page, contextId });
    
    // Handle page close event
    page.on('close', () => {
      this.pages.delete(pageId);
    });

    return { page, pageId };
  }

  /**
   * Get a page by ID
   * @param {string} pageId - Page identifier
   * @returns {Page|null}
   */
  getPage(pageId) {
    const pageData = this.pages.get(pageId);
    return pageData ? pageData.page : null;
  }

  /**
   * Get a context by ID
   * @param {string} contextId - Context identifier
   * @returns {BrowserContext|null}
   */
  getContext(contextId) {
    return this.contexts.get(contextId) || null;
  }

  /**
   * Navigate to a URL
   * @param {string} pageId - Page identifier
   * @param {string} url - URL to navigate to
   * @param {Object} options - Navigation options
   * @returns {Promise<Response>}
   */
  async navigateTo(pageId, url, options = {}) {
    const page = this.getPage(pageId);
    if (!page) {
      throw new Error(`Page ${pageId} not found`);
    }

    return await page.goto(url, options);
  }

  /**
   * Take a screenshot
   * @param {string} pageId - Page identifier
   * @param {Object} options - Screenshot options
   * @returns {Promise<Buffer>}
   */
  async takeScreenshot(pageId, options = {}) {
    const page = this.getPage(pageId);
    if (!page) {
      throw new Error(`Page ${pageId} not found`);
    }

    return await page.screenshot(options);
  }

  /**
   * Execute JavaScript on the page
   * @param {string} pageId - Page identifier
   * @param {string|Function} script - Script to execute
   * @param {Array} args - Arguments to pass to the script
   * @returns {Promise<any>}
   */
  async evaluateScript(pageId, script, args = []) {
    const page = this.getPage(pageId);
    if (!page) {
      throw new Error(`Page ${pageId} not found`);
    }

    if (typeof script === 'function') {
      return await page.evaluate(script, ...args);
    } else {
      return await page.evaluate(script);
    }
  }

  /**
   * Find elements on the page
   * @param {string} pageId - Page identifier
   * @param {string} selector - CSS selector
   * @returns {Promise<Array>}
   */
  async findElements(pageId, selector) {
    const page = this.getPage(pageId);
    if (!page) {
      throw new Error(`Page ${pageId} not found`);
    }

    const elements = await page.$$(selector);
    return elements.map((element, index) => ({
      id: `element_${index}_${Date.now()}`,
      selector,
      element
    }));
  }

  /**
   * Click an element
   * @param {string} pageId - Page identifier
   * @param {string} selector - CSS selector
   * @param {Object} options - Click options
   * @returns {Promise<void>}
   */
  async clickElement(pageId, selector, options = {}) {
    const page = this.getPage(pageId);
    if (!page) {
      throw new Error(`Page ${pageId} not found`);
    }

    await page.click(selector, options);
  }

  /**
   * Type text into an element
   * @param {string} pageId - Page identifier
   * @param {string} selector - CSS selector
   * @param {string} text - Text to type
   * @param {Object} options - Type options
   * @returns {Promise<void>}
   */
  async typeText(pageId, selector, text, options = {}) {
    const page = this.getPage(pageId);
    if (!page) {
      throw new Error(`Page ${pageId} not found`);
    }

    await page.fill(selector, text, options);
  }

  /**
   * Wait for an element to be visible
   * @param {string} pageId - Page identifier
   * @param {string} selector - CSS selector
   * @param {Object} options - Wait options
   * @returns {Promise<ElementHandle>}
   */
  async waitForElement(pageId, selector, options = {}) {
    const page = this.getPage(pageId);
    if (!page) {
      throw new Error(`Page ${pageId} not found`);
    }

    return await page.waitForSelector(selector, options);
  }

  /**
   * Close a specific page
   * @param {string} pageId - Page identifier
   * @returns {Promise<void>}
   */
  async closePage(pageId) {
    const pageData = this.pages.get(pageId);
    if (pageData) {
      await pageData.page.close();
      this.pages.delete(pageId);
    }
  }

  /**
   * Close a specific context
   * @param {string} contextId - Context identifier
   * @returns {Promise<void>}
   */
  async closeContext(contextId) {
    const context = this.contexts.get(contextId);
    if (context) {
      await context.close();
      this.contexts.delete(contextId);
      
      // Clean up associated pages
      for (const [pageId, pageData] of this.pages.entries()) {
        if (pageData.contextId === contextId) {
          this.pages.delete(pageId);
        }
      }
    }
  }

  /**
   * Check if connected to server
   * @returns {boolean}
   */
  isServerConnected() {
    return this.isConnected && this.browser && this.browser.isConnected();
  }

  /**
   * Get server health status
   * @returns {Promise<Object>}
   */
  async getServerHealth() {
    try {
      const response = await fetch(this.serverUrl.replace('ws://', 'http://').replace('/playwright', '/health'));
      return {
        connected: this.isServerConnected(),
        serverResponse: response.ok,
        contexts: this.contexts.size,
        pages: this.pages.size
      };
    } catch (error) {
      return {
        connected: false,
        serverResponse: false,
        error: error.message,
        contexts: this.contexts.size,
        pages: this.pages.size
      };
    }
  }

  /**
   * Disconnect from the server and clean up resources
   * @returns {Promise<void>}
   */
  async disconnect() {
    try {
      // Close all pages
      for (const [pageId] of this.pages) {
        await this.closePage(pageId);
      }

      // Close all contexts
      for (const [contextId] of this.contexts) {
        await this.closeContext(contextId);
      }

      // Close browser connection
      if (this.browser) {
        await this.browser.close();
        this.browser = null;
      }

      this.isConnected = false;
      console.log('Disconnected from Playwright server');
    } catch (error) {
      console.error('Error during disconnect:', error);
      throw error;
    }
  }
}

export default PlaywrightServerClient;