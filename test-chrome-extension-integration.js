/**
 * Chrome Extension Integration Test
 * Tests the integration between the Chrome extension and the codegen service
 */

import { chromium } from 'playwright';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

class ChromeExtensionIntegrationTest {
  constructor() {
    this.extensionPath = path.join(__dirname, 'chrome-extension');
    this.testResults = {
      extensionLoaded: false,
      backendConnection: false,
      elementInspection: false,
      recordingFunctionality: false,
      codeGeneration: false,
      exportFunctionality: false,
      overallSuccess: false
    };
  }

  async runTests() {
    console.log('🚀 Starting Chrome Extension Integration Tests...\n');
    
    let browser = null;
    
    try {
      // Verify extension files exist
      await this.verifyExtensionFiles();
      
      // Launch browser with extension
      const { browser: browserInstance, context, extensionId } = await this.launchBrowserWithExtension();
      browser = browserInstance;
      
      try {
        // Run all tests
        await this.testExtensionLoading(context, extensionId);
        await this.testBackendConnection(context);
        await this.testElementInspection(context);
        await this.testRecordingFunctionality(context);
        await this.testCodeGeneration(context);
        await this.testExportFunctionality(context);
      } catch (testError) {
        console.log('❌ Test execution error:', testError.message);
      }
      
    } catch (error) {
      console.error('❌ Test setup failed:', error.message);
    } finally {
      // Always attempt to close browser if it was created
      if (browser) {
        try {
          await browser.close();
        } catch (closeError) {
          console.error('Warning: Error closing browser:', closeError.message);
        }
      }
    }
    
    this.printResults();
  }

  async verifyExtensionFiles() {
    console.log('📁 Verifying extension files...');
    
    const requiredFiles = [
      'manifest.json',
      'background.js',
      'content-script.js',
      'content-script.css',
      'popup.html',
      'popup.js',
      'ai-inspector.js',
      'injected-script.js'
    ];
    
    for (const file of requiredFiles) {
      const filePath = path.join(this.extensionPath, file);
      if (!fs.existsSync(filePath)) {
        throw new Error(`Required extension file missing: ${file}`);
      }
    }
    
    console.log('✅ All extension files verified\n');
  }

  async launchBrowserWithExtension() {
    console.log('🌐 Launching browser with extension...');
    
    const context = await chromium.launchPersistentContext('', {
      headless: false, // Extension testing requires headed mode
      args: [
        `--disable-extensions-except=${this.extensionPath}`,
        `--load-extension=${this.extensionPath}`,
        '--no-sandbox',
        '--disable-dev-shm-usage',
        '--disable-web-security',
        '--disable-features=VizDisplayCompositor'
      ],
      timeout: 30000 // 30 second timeout for browser launch
    });

    // Wait for service worker (background script) with timeout
    let serviceWorker = context.serviceWorkers()[0];
    if (!serviceWorker) {
      try {
        serviceWorker = await Promise.race([
          context.waitForEvent('serviceworker'),
          new Promise((_, reject) => 
            setTimeout(() => reject(new Error('Service worker timeout')), 10000)
          )
        ]);
      } catch (error) {
        console.log('⚠️ Service worker not detected, continuing with tests...');
        return { browser: context, context, extensionId: 'unknown' };
      }
    }

    const extensionId = serviceWorker.url().split('/')[2];
    console.log(`✅ Extension loaded with ID: ${extensionId}\n`);
    
    return { browser: context, context, extensionId };
  }

  async testExtensionLoading(context, extensionId) {
    console.log('🔌 Testing extension loading...');
    
    try {
      // Create a test page with a proper URL that matches content script patterns
      const page = await context.newPage();
      await page.goto('https://example.com');
      
      // Wait for content script to load and DOM to be ready
      await page.waitForTimeout(3000);
      
      // Check if content script is injected by looking for the class or instance
      const contentScriptLoaded = await page.evaluate(() => {
        // Check for the global variable we exposed in content-script.js
        return typeof window.PlaywrightExtensionContentScript !== 'undefined' ||
               // Also check for the class definition
               typeof window.PlaywrightExtensionContentScript !== 'undefined' ||
               // Check if the script has been injected by looking for specific elements or functions
               document.querySelector('[data-playwright-extension]') !== null ||
               // Check if any extension-related scripts are present
               Array.from(document.scripts).some(script => 
                 script.src && script.src.includes('chrome-extension')
               );
      });
      
      if (contentScriptLoaded) {
        this.testResults.extensionLoaded = true;
        console.log('✅ Extension loaded successfully');
      } else {
        console.log('❌ Extension content script not loaded');
        
        // Debug information
        const debugInfo = await page.evaluate(() => {
          return {
            hasPlaywrightExtension: typeof window.PlaywrightExtensionContentScript !== 'undefined',
            extensionScripts: Array.from(document.scripts)
              .filter(script => script.src && script.src.includes('chrome-extension'))
              .map(script => script.src),
            documentReadyState: document.readyState,
            url: window.location.href
          };
        });
        console.log('   Debug info:', debugInfo);
      }
      
      await page.close();
    } catch (error) {
      console.log('❌ Extension loading test failed:', error.message);
    }
    
    console.log('');
  }

  async testBackendConnection(context) {
    console.log('🔗 Testing backend connection...');
    
    try {
      const page = await context.newPage();
      await page.goto('http://localhost:3001/api/health');
      
      const healthCheck = await page.textContent('body');
      const healthData = JSON.parse(healthCheck);
      if (healthData && healthData.status === 'healthy') {
        this.testResults.backendConnection = true;
        console.log('✅ Backend connection successful');
      } else {
        console.log('❌ Backend connection failed');
      }
      
      await page.close();
    } catch (error) {
      console.log('❌ Backend connection test failed:', error.message);
    }
    
    console.log('');
  }

  async testElementInspection(context) {
    console.log('🔍 Testing element inspection...');
    
    try {
      const page = await context.newPage();
      
      // Listen for console messages from the page
      page.on('console', msg => {
        if (msg.text().includes('Toggle result') || msg.text().includes('Test element') || msg.text().includes('Highlight result') || msg.text().includes('Final inspection')) {
          console.log('   Page console:', msg.text());
        }
      });
      
      await page.goto('https://example.com');
      
      // Wait for content script and page to load with shorter timeout
      await page.waitForTimeout(3000);
      
      // First check if the extension is loaded at all
      const extensionCheck = await page.evaluate(() => {
        return {
          hasExtension: typeof window.PlaywrightExtensionContentScript !== 'undefined',
          windowKeys: Object.keys(window).filter(key => key.includes('Playwright') || key.includes('Extension')),
          scripts: Array.from(document.scripts).map(s => s.src).filter(src => src.includes('chrome-extension'))
        };
      });
      
      console.log('   Extension check:', extensionCheck);
      
      // Simulate element inspection by checking if the extension can interact with elements
      const inspectionResult = await page.evaluate(() => {
        if (typeof window.PlaywrightExtensionContentScript !== 'undefined') {
          try {
            const extension = window.PlaywrightExtensionContentScript;
            
            // Check if inspection methods exist
            if (typeof extension.toggleInspectionMode === 'function' &&
                typeof extension.highlightElement === 'function') {
              
              // Try to activate inspection mode
              const toggleResult = extension.toggleInspectionMode();
              console.log('Toggle result:', toggleResult, 'Inspection mode:', extension.isInspectionMode);
              
              // Find a test element - ensure we have one
              const testElement = document.querySelector('h1') || 
                                document.querySelector('div') || 
                                document.querySelector('p') ||
                                document.querySelector('body');
              
              console.log('Test element found:', testElement ? testElement.tagName : 'none');
              
              if (testElement) {
                // Try to highlight the element
                const highlightResult = extension.highlightElement(testElement);
                console.log('Highlight result:', highlightResult);
                
                // Check if inspection mode is active
                const isActive = extension.isInspectionMode === true;
                console.log('Final inspection mode check:', isActive, extension.isInspectionMode);
                return isActive;
              } else {
                console.log('No test element found for inspection');
                return false;
              }
            } else {
              console.log('Required inspection methods not found');
              return false;
            }
          } catch (error) {
            console.error('Element inspection test error:', error);
            return false;
          }
        }
        console.log('PlaywrightExtensionContentScript not found');
        return false;
      });
      
      console.log('   Inspection result from page.evaluate:', inspectionResult);
      
      if (inspectionResult) {
        this.testResults.elementInspection = true;
        console.log('✅ Element inspection working');
      } else {
        console.log('❌ Element inspection failed');
        
        // Debug information
        const debugInfo = await page.evaluate(() => {
          if (typeof window.PlaywrightExtensionContentScript !== 'undefined') {
            const extension = window.PlaywrightExtensionContentScript;
            return {
              hasToggleInspectionMode: typeof extension.toggleInspectionMode === 'function',
              hasHighlightElement: typeof extension.highlightElement === 'function',
              isInspectionMode: extension.isInspectionMode || false,
              availableMethods: Object.getOwnPropertyNames(Object.getPrototypeOf(extension))
            };
          }
          return { extensionNotFound: true };
        });
        console.log('   Debug info:', debugInfo);
      }
      
      await page.close();
    } catch (error) {
      console.log('❌ Element inspection test failed:', error.message);
    }
    
    console.log('');
  }

  async testRecordingFunctionality(context) {
    console.log('📹 Testing recording functionality...');
    
    try {
      const page = await context.newPage();
      await page.goto('https://example.com');
      
      // Wait for content script and page to load
      await page.waitForTimeout(3000);
      
      // Test recording functionality by checking if the extension can handle recording
      const recordingResult = await page.evaluate(() => {
        if (typeof window.PlaywrightExtensionContentScript !== 'undefined') {
          try {
            const extension = window.PlaywrightExtensionContentScript;
            
            // Check if recording methods exist
            if (typeof extension.toggleRecording === 'function' &&
                typeof extension.startRecording === 'function' &&
                typeof extension.stopRecording === 'function') {
              
              // Try to start recording
              extension.startRecording();
              
              // Simulate a user action
              const testElement = document.querySelector('h1') || document.querySelector('div') || document.body;
              if (testElement) {
                // Simulate a click event
                const clickEvent = new MouseEvent('click', { bubbles: true });
                testElement.dispatchEvent(clickEvent);
                
                // Try to stop recording
                extension.stopRecording();
                return true;
              }
            }
          } catch (error) {
            console.error('Recording test error:', error);
          }
        }
        return false;
      });
      
      if (recordingResult) {
        this.testResults.recordingFunctionality = true;
        console.log('✅ Recording functionality working');
      } else {
        console.log('❌ Recording functionality failed');
        
        // Debug information
        const debugInfo = await page.evaluate(() => {
          if (typeof window.PlaywrightExtensionContentScript !== 'undefined') {
            const extension = window.PlaywrightExtensionContentScript;
            return {
              hasToggleRecording: typeof extension.toggleRecording === 'function',
              hasStartRecording: typeof extension.startRecording === 'function',
              hasStopRecording: typeof extension.stopRecording === 'function',
              isRecording: extension.isRecording || false,
              availableMethods: Object.getOwnPropertyNames(Object.getPrototypeOf(extension))
            };
          }
          return { extensionNotFound: true };
        });
        console.log('   Debug info:', debugInfo);
      }
      
      await page.close();
    } catch (error) {
      console.log('❌ Recording functionality test failed:', error.message);
    }
    
    console.log('');
  }

  async testCodeGeneration(context) {
    console.log('⚙️ Testing code generation...');
    
    try {
      // Test direct API call to codegen service using proper POST request
      const page = await context.newPage();
      
      const response = await page.evaluate(async () => {
        const res = await fetch('http://localhost:3001/api/codegen/start', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            url: 'https://example.com',
            browserName: 'chromium'
          })
        });
        
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}: ${res.statusText}`);
        }
        
        return await res.json();
      });
      
      if (response && response.data && response.data.sessionId) {
        this.testResults.codeGeneration = true;
        console.log('✅ Code generation service accessible');
        console.log(`   Session ID: ${response.data.sessionId}`);
      } else {
        console.log('❌ Code generation service failed - no session ID returned');
      }
      
      await page.close();
    } catch (error) {
      console.log('❌ Code generation test failed:', error.message);
    }
    
    console.log('');
  }

  async testExportFunctionality(context) {
    console.log('📤 Testing export functionality...');
    
    try {
      // Test export API endpoint
      const page = await context.newPage();
      
      // First start a session using proper POST request
      const startResponse = await page.evaluate(async () => {
        const res = await fetch('http://localhost:3001/api/codegen/start', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            url: 'https://example.com',
            browserName: 'chromium'
          })
        });
        
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}: ${res.statusText}`);
        }
        
        return await res.json();
      });
      
      if (startResponse && startResponse.data && startResponse.data.sessionId) {
        // Test export using POST request
        const exportResponse = await page.evaluate(async (sessionId) => {
          const res = await fetch(`http://localhost:3001/api/codegen/export/${sessionId}`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              format: 'playwright',
              language: 'javascript'
            })
          });
          
          if (!res.ok) {
            throw new Error(`HTTP ${res.status}: ${res.statusText}`);
          }
          
          return await res.json();
        }, startResponse.data.sessionId);
        
        if (exportResponse && exportResponse.status === 'success') {
          this.testResults.exportFunctionality = true;
          console.log('✅ Export functionality working');
        } else {
          console.log('❌ Export functionality failed');
        }
      } else {
        console.log('❌ Could not start session for export test');
      }
      
      await page.close();
    } catch (error) {
      console.log('❌ Export functionality test failed:', error.message);
    }
    
    console.log('');
  }

  printResults() {
    console.log('📊 Chrome Extension Integration Test Results:');
    console.log('=' .repeat(50));
    
    const results = [
      { name: 'Extension Loading', status: this.testResults.extensionLoaded },
      { name: 'Backend Connection', status: this.testResults.backendConnection },
      { name: 'Element Inspection', status: this.testResults.elementInspection },
      { name: 'Recording Functionality', status: this.testResults.recordingFunctionality },
      { name: 'Code Generation', status: this.testResults.codeGeneration },
      { name: 'Export Functionality', status: this.testResults.exportFunctionality }
    ];
    
    results.forEach(result => {
      const icon = result.status ? '✅' : '❌';
      const status = result.status ? 'PASS' : 'FAIL';
      console.log(`${icon} ${result.name}: ${status}`);
    });
    
    console.log('=' .repeat(50));
    
    const passedTests = results.filter(r => r.status).length;
    const totalTests = results.length;
    const successRate = Math.round((passedTests / totalTests) * 100);
    
    console.log(`📈 Overall Success Rate: ${successRate}% (${passedTests}/${totalTests})`);
    
    if (this.testResults.overallSuccess) {
      console.log('🎉 Chrome Extension Integration: FULLY OPERATIONAL');
    } else {
      console.log('⚠️  Chrome Extension Integration: PARTIALLY OPERATIONAL');
    }
    
    console.log('');
  }
}

// Run the tests
const tester = new ChromeExtensionIntegrationTest();
tester.runTests().catch(console.error);

export default ChromeExtensionIntegrationTest;