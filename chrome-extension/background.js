/**
 * Background Service Worker for AI Playwright Testing Suite Chrome Extension
 * Handles communication between extension and backend server
 */

// Import configuration
importScripts('config.js');

class BackgroundService {
    constructor() {
        this.config = new ExtensionConfig();
        this.BACKEND_URL = null;
        this.initializeConfig();
    }

    async initializeConfig() {
        this.BACKEND_URL = await this.config.getEffectiveBackendUrl();
        console.log('Background service initialized with backend URL:', this.BACKEND_URL);
    }
}

const backgroundService = new BackgroundService();
let BACKEND_URL = 'http://localhost:3001';
let isConnected = false;
let activeTab = null;

// Extension installation and startup
chrome.runtime.onInstalled.addListener(() => {
  console.log('AI Playwright Testing Suite Extension installed');
  initializeExtension();
});

chrome.runtime.onStartup.addListener(() => {
  console.log('AI Playwright Testing Suite Extension started');
  initializeExtension();
});

async function initializeExtension() {
  try {
    // Check backend connectivity
    const response = await fetch(`${BACKEND_URL}/api/health`);
    if (response.ok) {
      isConnected = true;
      console.log('Connected to Playwright backend server');
      
      // Set extension badge to indicate connection status
      chrome.action.setBadgeText({ text: '✓' });
      chrome.action.setBadgeBackgroundColor({ color: '#4CAF50' });
    }
  } catch (error) {
    console.warn('Backend server not available:', error.message);
    isConnected = false;
    chrome.action.setBadgeText({ text: '✗' });
    chrome.action.setBadgeBackgroundColor({ color: '#F44336' });
  }
}

// Handle messages from content scripts and popup
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  console.log('Background received message:', message);

  switch (message.type) {
    case 'HEALTH_CHECK':
      handleHealthCheck(sendResponse);
      break;
    
    case 'REGISTER_ELEMENT':
      handleElementRegistration(message.data, sendResponse);
      break;
    
    case 'DISCOVER_ELEMENTS':
      handleElementDiscovery(message.data, sendResponse);
      break;
    
    case 'GENERATE_TEST':
      handleTestGeneration(message.data, sendResponse);
      break;
    
    case 'SAVE_AI_ELEMENTS':
      handleSaveAIElements(message.data, sendResponse);
      break;
    
    case 'GET_AI_ELEMENTS':
      handleGetAIElements(message.data, sendResponse);
      break;
    
    case 'START_RECORDING':
      handleStartRecording(message.data, sendResponse);
      break;
    
    case 'STOP_RECORDING':
      handleStopRecording(sendResponse);
      break;
    
    case 'START_NATIVE_RECORDING':
      handleStartNativeRecording(message.data, sendResponse);
      break;
    
    case 'STOP_NATIVE_RECORDING':
      handleStopNativeRecording(sendResponse);
      break;
    
    case 'GET_GENERATED_CODE':
      handleGetGeneratedCode(sendResponse);
      break;
    
    case 'CONVERT_CODE':
      handleConvertCode(message.data, sendResponse);
      break;
    
    case 'GET_CODEGEN_ENGINES':
      handleGetCodegenEngines(sendResponse);
      break;

    default:
      console.warn('Unknown message type:', message.type);
      sendResponse({ success: false, error: 'Unknown message type' });
  }

  return true; // Keep message channel open for async response
});

// Tab management
chrome.tabs.onActivated.addListener(async (activeInfo) => {
  activeTab = activeInfo.tabId;
  
  // Inject content script if not already present
  try {
    await chrome.scripting.executeScript({
      target: { tabId: activeTab },
      files: ['content-script.js']
    });
  } catch (error) {
    // Content script might already be injected
    console.log('Content script injection skipped:', error.message);
  }
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === 'complete' && tab.url) {
    // Notify content script about page load completion
    chrome.tabs.sendMessage(tabId, {
      type: 'PAGE_LOADED',
      url: tab.url
    }).catch(() => {
      // Tab might not have content script yet
    });
  }
});

// Backend API communication functions
async function handleHealthCheck(sendResponse) {
  try {
    const response = await fetch(`${BACKEND_URL}/api/health`);
    const data = await response.json();
    
    isConnected = response.ok;
    sendResponse({ 
      success: true, 
      connected: isConnected,
      data: data 
    });
    
    // Update badge
    chrome.action.setBadgeText({ text: isConnected ? '✓' : '✗' });
    chrome.action.setBadgeBackgroundColor({ 
      color: isConnected ? '#4CAF50' : '#F44336' 
    });
    
  } catch (error) {
    isConnected = false;
    sendResponse({ 
      success: false, 
      connected: false,
      error: error.message 
    });
    
    chrome.action.setBadgeText({ text: '✗' });
    chrome.action.setBadgeBackgroundColor({ color: '#F44336' });
  }
}

async function handleElementRegistration(data, sendResponse) {
  try {
    const response = await fetch(`${BACKEND_URL}/api/ai/elements/save`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        url: data.url,
        elements: [data.element]
      })
    });

    const result = await response.json();
    sendResponse({ success: response.ok, data: result });
    
  } catch (error) {
    sendResponse({ success: false, error: error.message });
  }
}

async function handleElementDiscovery(data, sendResponse) {
  try {
    const response = await fetch(`${BACKEND_URL}/api/discover-elements`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        url: data.url,
        browserName: 'chromium',
        context: data.context || {}
      })
    });

    const result = await response.json();
    sendResponse({ success: response.ok, data: result });
    
  } catch (error) {
    sendResponse({ success: false, error: error.message });
  }
}

async function handleTestGeneration(data, sendResponse) {
  try {
    const response = await fetch(`${BACKEND_URL}/api/codegen/generate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        url: data.url,
        actions: data.actions,
        language: data.language || 'javascript',
        framework: data.framework || 'playwright'
      })
    });

    const result = await response.json();
    sendResponse({ success: response.ok, data: result });
    
  } catch (error) {
    sendResponse({ success: false, error: error.message });
  }
}

// New function to start native Playwright recording
async function handleStartNativeRecording(data, sendResponse) {
  try {
    const response = await fetch(`${BACKEND_URL}/api/codegen/start`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        browserName: data.browserName || 'chromium',
        language: data.language || 'javascript',
        url: data.url || 'about:blank',
        viewport: data.viewport || { width: 1280, height: 720 },
        testIdAttribute: data.testIdAttribute || 'data-testid',
        generateAssertions: data.generateAssertions !== false,
        healingMode: data.healingMode !== false,
        useNativeRecording: data.useNativeRecording !== false
      })
    });

    const result = await response.json();
    
    if (result.status === 'success') {
      // Store session info for later retrieval
      await chrome.storage.local.set({
        nativeRecordingSession: {
          sessionId: result.data.sessionId,
          language: data.language || 'javascript',
          startTime: Date.now()
        }
      });
    }
    
    sendResponse({ success: response.ok, data: result });
    
  } catch (error) {
    sendResponse({ success: false, error: error.message });
  }
}

// New function to stop native Playwright recording
async function handleStopNativeRecording(sendResponse) {
  try {
    const sessionData = await chrome.storage.local.get(['nativeRecordingSession']);
    
    if (!sessionData.nativeRecordingSession) {
      sendResponse({ success: false, error: 'No active recording session found' });
      return;
    }

    const response = await fetch(`${BACKEND_URL}/api/codegen/stop`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        sessionId: sessionData.nativeRecordingSession.sessionId
      })
    });

    const result = await response.json();
    
    // Clear session data
    await chrome.storage.local.remove(['nativeRecordingSession']);
    
    sendResponse({ success: response.ok, data: result });
    
  } catch (error) {
    sendResponse({ success: false, error: error.message });
  }
}

// New function to get generated code from active session
async function handleGetGeneratedCode(sendResponse) {
  try {
    const sessionData = await chrome.storage.local.get(['nativeRecordingSession']);
    
    if (!sessionData.nativeRecordingSession) {
      sendResponse({ success: false, error: 'No active recording session found' });
      return;
    }

    const response = await fetch(`${BACKEND_URL}/api/codegen/code/${sessionData.nativeRecordingSession.sessionId}`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
      }
    });

    const result = await response.json();
    sendResponse({ success: response.ok, data: result });
    
  } catch (error) {
    sendResponse({ success: false, error: error.message });
  }
}

// New function to convert code to different languages
async function handleConvertCode(data, sendResponse) {
  try {
    const response = await fetch(`${BACKEND_URL}/api/codegen/convert`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        code: data.code,
        fromLanguage: data.fromLanguage || 'javascript',
        toLanguage: data.toLanguage,
        framework: data.framework || 'playwright'
      })
    });

    const result = await response.json();
    sendResponse({ success: response.ok, data: result });
    
  } catch (error) {
    sendResponse({ success: false, error: error.message });
  }
}

// New function to get available codegen engines
async function handleGetCodegenEngines(sendResponse) {
  try {
    const response = await fetch(`${BACKEND_URL}/api/codegen/engines`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
      }
    });

    const result = await response.json();
    sendResponse({ success: response.ok, data: result });
    
  } catch (error) {
    sendResponse({ success: false, error: error.message });
  }
}

async function handleSaveAIElements(data, sendResponse) {
  try {
    const response = await fetch(`${BACKEND_URL}/api/ai/elements/save`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(data)
    });

    const result = await response.json();
    sendResponse({ success: response.ok, data: result });
    
  } catch (error) {
    sendResponse({ success: false, error: error.message });
  }
}

async function handleGetAIElements(data, sendResponse) {
  try {
    const params = new URLSearchParams({
      url: data.url,
      ...(data.suiteId && { suiteId: data.suiteId })
    });
    
    const response = await fetch(`${BACKEND_URL}/api/ai/elements?${params}`);
    const result = await response.json();
    
    sendResponse({ success: response.ok, data: result });
    
  } catch (error) {
    sendResponse({ success: false, error: error.message });
  }
}

async function handleStartRecording(data, sendResponse) {
  try {
    // Get current active tab info
    const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
    
    // Store recording state with enhanced data
    await chrome.storage.local.set({
      isRecording: true,
      recordingData: {
        url: data?.url || activeTab?.url || 'about:blank',
        startTime: Date.now(),
        actions: [],
        tabId: activeTab?.id,
        sessionId: `rec_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
      }
    });
    
    // Clear any previous generated code
    await chrome.storage.local.remove(['generatedCode']);
    
    sendResponse({ 
      success: true, 
      message: 'Recording started',
      sessionId: `rec_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
    });
    
  } catch (error) {
    console.error('Error in handleStartRecording:', error);
    sendResponse({ success: false, error: error.message });
  }
}

async function handleStopRecording(sendResponse) {
  try {
    // Get current recording data from storage
    const result = await chrome.storage.local.get(['recordingData', 'isRecording']);
    
    // Update recording state
    await chrome.storage.local.set({ isRecording: false });
    
    const recordingData = result.recordingData || { actions: [] };
    
    // If we have actions, try to generate code via backend API
    if (recordingData.actions && recordingData.actions.length > 0) {
      try {
        // Send actions to backend for code generation
        const response = await fetch(`${BACKEND_URL}/api/codegen/generate`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            url: recordingData.url || 'about:blank',
            actions: recordingData.actions,
            language: 'javascript',
            framework: 'playwright',
            timestamp: Date.now()
          })
        });

        if (response.ok) {
          const codegenResult = await response.json();
          
          // Store generated code for retrieval
          await chrome.storage.local.set({
            generatedCode: {
              code: codegenResult.code || codegenResult.data?.code,
              language: codegenResult.language || 'javascript',
              timestamp: Date.now(),
              success: codegenResult.success
            }
          });
          
          sendResponse({ 
            success: true, 
            data: {
              ...recordingData,
              generatedCode: codegenResult.code || codegenResult.data?.code,
              codegenSuccess: codegenResult.success
            }
          });
        } else {
          console.warn('Backend code generation failed:', response.statusText);
          sendResponse({ 
            success: true, 
            data: recordingData,
            warning: 'Code generation failed: ' + response.statusText
          });
        }
      } catch (codegenError) {
        console.warn('Code generation request failed:', codegenError);
        sendResponse({ 
          success: true, 
          data: recordingData,
          warning: 'Code generation unavailable: ' + codegenError.message
        });
      }
    } else {
      // No actions recorded
      sendResponse({ 
        success: true, 
        data: recordingData,
        warning: 'No actions were recorded'
      });
    }
    
  } catch (error) {
    console.error('Error in handleStopRecording:', error);
    sendResponse({ success: false, error: error.message });
  }
}

// Periodic health check
setInterval(async () => {
  if (!isConnected) {
    await initializeExtension();
  }
}, 30000); // Check every 30 seconds