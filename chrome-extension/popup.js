// Simplified AI Playwright Recorder Popup

class RecorderPopup {
    constructor() {
        this.backendUrl = 'http://localhost:3001';
        this.isRecording = false;
        this.currentSessionId = null;
        this.recordedActions = [];
        this.scriptTimer = null;
        this.updateTimer = null;
        this.chromeApiAvailable = typeof chrome !== 'undefined' && chrome.tabs && chrome.runtime;
        
        console.log('RecorderPopup initialized');
        console.log('Chrome API available:', this.chromeApiAvailable);
        
        this.initializeElements();
        this.attachEventListeners();
        this.setupMessageListener();
        this.updateRecordingUI();
    }

    initializeElements() {
        // Get UI elements
        this.statusIndicator = document.getElementById('statusIndicator');
        this.statusText = document.getElementById('statusText');
        this.recordButton = document.getElementById('recordButton');
        this.recordIcon = document.getElementById('recordIcon');
        this.recordText = document.getElementById('recordText');
        this.stopButton = document.getElementById('stopButton');
        this.actionsCount = document.getElementById('actionsCount');
        this.actionCount = document.getElementById('actionCount');
        this.scriptPreview = document.getElementById('scriptPreview');
        this.scriptContent = document.getElementById('scriptContent');
        
        // Debug: Check if elements are found
        console.log('Elements initialized:', {
            statusIndicator: !!this.statusIndicator,
            statusText: !!this.statusText,
            recordButton: !!this.recordButton,
            recordIcon: !!this.recordIcon,
            recordText: !!this.recordText,
            stopButton: !!this.stopButton,
            actionsCount: !!this.actionsCount,
            actionCount: !!this.actionCount,
            scriptPreview: !!this.scriptPreview,
            scriptContent: !!this.scriptContent
        });
    }

    attachEventListeners() {
        // Record button click handler
        this.recordButton.addEventListener('click', () => {
            if (this.isRecording) {
                this.stopRecording();
            } else {
                this.startRecording();
            }
        });

        // Stop button click handler
        this.stopButton.addEventListener('click', () => {
            this.stopRecording();
        });
    }

    setupMessageListener() {
        // Listen for messages from content script
        if (this.chromeApiAvailable) {
            chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
                this.handleMessage(message, sender, sendResponse);
                return true; // Keep the message channel open for async responses
            });
        }
    }

    async checkBackendStatus() {
        try {
            const response = await fetch(`${this.backendUrl}/api/health`);
            if (response.ok) {
                this.updateStatus('connected', 'Backend Connected');
            } else {
                this.updateStatus('disconnected', 'Backend Unavailable');
            }
        } catch (error) {
            this.updateStatus('disconnected', 'Backend Offline');
        }
    }

    updateStatus(status, text) {
        this.statusText.textContent = text;
        this.statusIndicator.className = `status-indicator ${status === 'connected' ? '' : 'recording'}`;
    }

    async startRecording() {
        try {
            console.log('startRecording called');
            
            // Check Chrome API availability
            if (!this.chromeApiAvailable) {
                console.error('Chrome API not available');
                this.showError('❌ Chrome extension API not available');
                return;
            }

            // Get current active tab
            const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
            console.log('Active tab:', tab);
            
            if (!tab) {
                console.error('No active tab found');
                this.showError('❌ No active tab found');
                return;
            }

            // Start native Playwright recording via backend API
            const startUrl = `${this.backendUrl}/api/codegen/start`;
            console.log('Making start request to:', startUrl);
            
            const requestBody = {
                browserName: 'chromium',
                language: 'javascript',
                url: tab.url,
                viewport: { width: 1280, height: 720 },
                testIdAttribute: 'data-testid',
                generateAssertions: true,
                healingMode: true,
                useNativeRecording: true
            };
            console.log('Request body:', requestBody);
            
            const response = await fetch(startUrl, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(requestBody)
            });

            console.log('Start response status:', response.status);
            console.log('Start response ok:', response.ok);

            const result = await response.json();
            console.log('Native recording start response:', result);

            if (response.ok && result.status === 'success') {
                // Store session info
                this.currentSessionId = result.data.sessionId;
                console.log('Session ID set to:', this.currentSessionId);
                
                // Update UI state
                this.isRecording = true;
                this.recordedActions = [];
                console.log('Setting isRecording to true, calling updateRecordingUI');
                this.updateRecordingUI();
                
                // Start real-time script generation
                this.startScriptGenerationTimer();
                
                this.showSuccess('Native Playwright recording started! Interact with the page to capture actions.');
            } else {
                console.error('Start recording failed:', result);
                throw new Error(result.error || 'Failed to start native recording');
            }
            
        } catch (error) {
            console.error('Failed to start recording:', error);
            this.showError('Failed to start recording: ' + error.message);
            
            // Reset state on error
            this.isRecording = false;
            this.currentSessionId = null;
            this.updateRecordingUI();
        }
    }

    // Start timer for real-time script generation
    startScriptGenerationTimer() {
        // Clear any existing timer
        if (this.scriptTimer) {
            clearInterval(this.scriptTimer);
        }
        
        // Update script preview every 2 seconds while recording
        this.scriptTimer = setInterval(() => {
            if (this.isRecording) {
                this.generateScriptPreview();
            } else {
                clearInterval(this.scriptTimer);
                this.scriptTimer = null;
            }
        }, 2000);
    }

    async stopRecording() {
        try {
            console.log('stopRecording called');
            console.log('Current session ID:', this.currentSessionId);
            
            if (!this.currentSessionId) {
                console.error('No active session to stop');
                this.showError('❌ No active recording session');
                return;
            }

            // Clear script generation timer
            if (this.scriptTimer) {
                clearInterval(this.scriptTimer);
                this.scriptTimer = null;
            }

            // Stop native Playwright recording via backend API
            const stopUrl = `${this.backendUrl}/api/codegen/stop/${this.currentSessionId}`;
            console.log('Making stop request to:', stopUrl);
            
            const response = await fetch(stopUrl, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                }
            });

            console.log('Stop response status:', response.status);
            console.log('Stop response ok:', response.ok);

            const result = await response.json();
            console.log('Native recording stop response:', result);

            if (response.ok && result.status === 'success') {
                // Update UI state
                this.isRecording = false;
                this.updateRecordingUI();
                
                // Generate final script preview
                await this.generateScriptPreview();
                
                this.showSuccess('Recording stopped! Generated code is ready.');
                
                // Fetch and display the final generated code
                await this.fetchGeneratedCode();
            } else {
                console.error('Stop recording failed:', result);
                throw new Error(result.error || 'Failed to stop native recording');
            }
            
        } catch (error) {
            console.error('Failed to stop recording:', error);
            this.showError('Failed to stop recording: ' + error.message);
            
            // Reset state on error
            this.isRecording = false;
            this.currentSessionId = null;
            this.updateRecordingUI();
        }
    }

    // Add method to update action count and generate script in real-time
    updateActionCount() {
        if (this.actionCount) {
            this.actionCount.textContent = this.recordedActions.length;
        }
        if (this.statusText && this.isRecording) {
            this.statusText.textContent = `Recording... (${this.recordedActions.length} actions)`;
        }
    }

    // Add method to generate and display script preview
    async generateScriptPreview() {
        if (!this.currentSessionId || this.recordedActions.length === 0) {
            if (this.scriptContent) {
                this.scriptContent.textContent = '// Script will appear here as you interact with the page';
            }
            return;
        }

        try {
            // Fetch current generated code from backend
            const codeUrl = `${this.backendUrl}/api/codegen/generated-code/${this.currentSessionId}`;
            const response = await fetch(codeUrl);
            
            if (response.ok) {
                const result = await response.json();
                if (result.status === 'success' && result.data && result.data.generatedCode) {
                    if (this.scriptContent) {
                        this.scriptContent.textContent = result.data.generatedCode;
                    }
                } else {
                    // Generate a basic preview based on recorded actions
                    const basicScript = this.generateBasicScript();
                    if (this.scriptContent) {
                        this.scriptContent.textContent = basicScript;
                    }
                }
            }
        } catch (error) {
            console.log('Could not fetch generated code, showing basic preview:', error);
            const basicScript = this.generateBasicScript();
            if (this.scriptContent) {
                this.scriptContent.textContent = basicScript;
            }
        }
    }

    // Generate a basic script preview from recorded actions
    generateBasicScript() {
        if (this.recordedActions.length === 0) {
            return '// Script will appear here as you interact with the page';
        }

        let script = `import { test, expect } from '@playwright/test';\n\n`;
        script += `test('recorded test', async ({ page }) => {\n`;
        script += `  // Navigate to page\n`;
        script += `  await page.goto('${window.location.href}');\n\n`;
        
        this.recordedActions.forEach((action, index) => {
            switch (action.type) {
                case 'click':
                    script += `  // Click action ${index + 1}\n`;
                    script += `  await page.click('${action.selector || action.element}');\n\n`;
                    break;
                case 'fill':
                case 'input':
                    script += `  // Fill input ${index + 1}\n`;
                    script += `  await page.fill('${action.selector || action.element}', '${action.value || ''}');\n\n`;
                    break;
                case 'navigate':
                    script += `  // Navigate ${index + 1}\n`;
                    script += `  await page.goto('${action.url}');\n\n`;
                    break;
                default:
                    script += `  // ${action.type} action ${index + 1}\n`;
                    script += `  // ${JSON.stringify(action)}\n\n`;
            }
        });
        
        script += `});`;
        return script;
    }

    updateRecordingUI() {
        console.log('updateRecordingUI called, isRecording:', this.isRecording);
        
        if (this.isRecording) {
            // Recording state
            this.recordButton.classList.add('recording');
            this.recordIcon.textContent = '⏸️';
            this.recordText.textContent = 'Pause';
            this.stopButton.style.display = 'block';
            this.statusIndicator.classList.add('recording');
            this.statusText.textContent = `Recording... (${this.recordedActions.length} actions)`;
            this.actionsCount.style.display = 'block';
            this.actionCount.textContent = this.recordedActions.length;
            this.scriptPreview.style.display = 'block';
            console.log('UI updated to recording state');
        } else {
            // Idle state
            this.recordButton.classList.remove('recording');
            this.recordIcon.textContent = '⏺️';
            this.recordText.textContent = 'Start Recording';
            this.stopButton.style.display = 'none';
            this.statusIndicator.classList.remove('recording');
            this.statusText.textContent = 'Ready to Record';
            this.actionsCount.style.display = 'none';
            this.scriptPreview.style.display = 'none';
            console.log('UI updated to idle state');
        }
    }

    async fetchGeneratedCode(sessionId) {
         try {
             console.log('fetchGeneratedCode called for session:', sessionId);
             const codeUrl = `${this.backendUrl}/api/codegen/generated-code/${sessionId}`;
             console.log('Fetching generated code from:', codeUrl);
             
             const response = await fetch(codeUrl);
             console.log('Generated code response status:', response.status);
             console.log('Generated code response ok:', response.ok);
             
             const result = await response.json();
             console.log('Generated code response:', result);
             
             if (response.ok && result.status === 'success' && result.data) {
                 if (result.data.generatedCode && result.data.generatedCode.trim()) {
                     console.log('Generated code found, displaying...');
                     await this.displayGeneratedCode(result.data.generatedCode, 'javascript');
                     this.showSuccess('Test script generated successfully!');
                 } else {
                     console.log('No generated code in response data');
                     this.showError('No test code was generated. Please ensure you interact with the page during recording.');
                 }
             } else {
                 console.error('Failed to fetch generated code:', result);
                 throw new Error(result.error || 'Failed to fetch generated code');
             }
         } catch (error) {
             console.error('Failed to fetch generated code:', error);
             this.showError('Failed to fetch generated code: ' + error.message);
         }
     }

    async generateTestScript() {
        try {
            this.updateStatus('generating', 'Generating test script...');
            
            // Send recorded actions to backend for code generation
            const response = await fetch(`${this.backendUrl}/api/codegen/generate`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    actions: this.recordedActions,
                    language: 'javascript',
                    framework: 'playwright',
                    timestamp: Date.now()
                })
            });

            if (response.ok) {
                const result = await response.json();
                
                if (result.success && result.code) {
                    // Open a new tab with the generated code
                    await this.displayGeneratedCode(result.code, result.language || 'javascript');
                    this.showSuccess('Test script generated successfully!');
                } else {
                    this.showError('Failed to generate test script: ' + (result.error || 'Unknown error'));
                }
            } else {
                this.showError('Backend error: ' + response.statusText);
            }
            
        } catch (error) {
            console.error('Code generation failed:', error);
            this.showError('Failed to generate test script');
        } finally {
            this.updateStatus('connected', 'Backend Connected');
        }
    }

    async displayGeneratedCode(code, language) {
        try {
            // Create a new tab with the generated code
            const codeHtml = `
<!DOCTYPE html>
<html>
<head>
    <title>Generated Test Script</title>
    <style>
        body { 
            font-family: 'Courier New', monospace; 
            margin: 20px; 
            background: #1e1e1e; 
            color: #d4d4d4; 
        }
        .header { 
            background: #2d2d30; 
            padding: 15px; 
            border-radius: 5px; 
            margin-bottom: 20px; 
        }
        .code-container { 
            background: #2d2d30; 
            padding: 20px; 
            border-radius: 5px; 
            overflow-x: auto; 
        }
        pre { 
            margin: 0; 
            white-space: pre-wrap; 
            word-wrap: break-word; 
        }
        .copy-btn {
            background: #0e639c;
            color: white;
            border: none;
            padding: 10px 20px;
            border-radius: 5px;
            cursor: pointer;
            margin-top: 15px;
        }
        .copy-btn:hover { background: #1177bb; }
    </style>
</head>
<body>
    <div class="header">
        <h2>🎭 Generated Playwright Test Script</h2>
        <p>Language: ${language.toUpperCase()} | Generated: ${new Date().toLocaleString()}</p>
        <button class="copy-btn" onclick="copyCode()">📋 Copy Code</button>
    </div>
    <div class="code-container">
        <pre id="code">${this.escapeHtml(code)}</pre>
    </div>
    <script>
        function copyCode() {
            const codeElement = document.getElementById('code');
            navigator.clipboard.writeText(codeElement.textContent).then(() => {
                alert('Code copied to clipboard!');
            });
        }
    </script>
</body>
</html>`;

            // Create blob and open in new tab
            const blob = new Blob([codeHtml], { type: 'text/html' });
            const url = URL.createObjectURL(blob);
            
            await chrome.tabs.create({ url: url });
            
        } catch (error) {
            console.error('Failed to display generated code:', error);
            this.showError('Failed to display generated code');
        }
    }

    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    async notifyBackend(event, data) {
        try {
            await fetch(`${this.backendUrl}/api/events`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    event,
                    data,
                    timestamp: Date.now()
                })
            });
        } catch (error) {
            console.log('Backend notification failed:', error);
        }
    }

    handleMessage(message, sender, sendResponse) {
        console.log('Popup received message:', message);
        
        if (message.type === 'ACTION_RECORDED' && this.isRecording) {
            // Track the recorded action
            this.recordedActions.push(message.action);
            console.log('Action recorded:', message.action);
            console.log('Total actions:', this.recordedActions.length);
            
            // Update action count display
            this.updateActionCount();
            
            // Trigger script preview update (debounced)
            if (this.updateTimer) {
                clearTimeout(this.updateTimer);
            }
            this.updateTimer = setTimeout(() => {
                this.generateScriptPreview();
            }, 500);
        }
        
        if (message.type === 'RECORDING_STATUS') {
            this.isRecording = message.isRecording;
            this.updateRecordingUI();
        }
        
        sendResponse({ success: true });
    }

    showSuccess(message) {
        this.showNotification(message, 'success');
    }

    showError(message) {
        this.showNotification(message, 'error');
    }

    showNotification(message, type) {
        // Create notification element
        const notification = document.createElement('div');
        notification.style.cssText = `
            position: fixed;
            top: 10px;
            right: 10px;
            padding: 12px 20px;
            border-radius: 5px;
            color: white;
            font-size: 14px;
            z-index: 1000;
            max-width: 280px;
            word-wrap: break-word;
            background: ${type === 'success' ? '#4CAF50' : '#f44336'};
            box-shadow: 0 4px 12px rgba(0,0,0,0.3);
            animation: slideIn 0.3s ease;
        `;
        notification.textContent = message;
        
        document.body.appendChild(notification);
        
        // Remove after 3 seconds
        setTimeout(() => {
            if (notification.parentNode) {
                notification.remove();
            }
        }, 3000);
    }
}

// Initialize popup when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    new RecorderPopup();
});

// Add slide-in animation
const style = document.createElement('style');
style.textContent = `
    @keyframes slideIn {
        from {
            transform: translateX(100%);
            opacity: 0;
        }
        to {
            transform: translateX(0);
            opacity: 1;
        }
    }
`;