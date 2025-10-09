/**
 * Simplified Content Script for AI Playwright Recorder Chrome Extension
 * Captures user interactions and sends them to popup for code generation
 */

class PlaywrightRecorderContentScript {
    constructor() {
        this.isRecording = false;
        this.recordedActions = [];
        this.highlightedElement = null;
        this.overlayContainer = null;
        this.actionCounter = 0;
        
        this.init();
    }

    async init() {
        console.log('Playwright Recorder Content Script initialized');
        
        // Check if extension context is valid
        if (!this.isExtensionContextValid()) {
            console.log('Extension context is invalid, not initializing');
            return;
        }
        
        // Create overlay container for highlights
        this.createOverlayContainer();
        
        // Setup event listeners for user interactions
        this.setupInteractionListeners();
        
        // Listen for messages from popup
        chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
            this.handleMessage(message, sender, sendResponse);
            return true;
        });
        
        // Notify popup that content script is ready
        this.notifyPopup('CONTENT_SCRIPT_READY', { url: window.location.href });
    }

    isExtensionContextValid() {
        try {
            return !!(chrome && chrome.runtime && chrome.runtime.sendMessage);
        } catch (error) {
            console.log('Extension context validation failed:', error.message);
            return false;
        }
    }

    createOverlayContainer() {
        // Create container for highlights and overlays
        this.overlayContainer = document.createElement('div');
        this.overlayContainer.id = 'playwright-recorder-overlay';
        this.overlayContainer.style.cssText = `
            position: fixed;
            top: 0;
            left: 0;
            width: 100%;
            height: 100%;
            pointer-events: none;
            z-index: 999999;
        `;
        document.body.appendChild(this.overlayContainer);
    }

    setupInteractionListeners() {
        // Capture clicks
        document.addEventListener('click', (event) => {
            if (this.isRecording) {
                this.recordAction('click', event.target, event);
                this.highlightElement(event.target);
            }
        }, true);

        // Capture input changes
        document.addEventListener('input', (event) => {
            if (this.isRecording && this.isInputElement(event.target)) {
                this.recordAction('input', event.target, event);
                this.highlightElement(event.target);
            }
        }, true);

        // Capture form submissions
        document.addEventListener('submit', (event) => {
            if (this.isRecording) {
                this.recordAction('submit', event.target, event);
                this.highlightElement(event.target);
            }
        }, true);

        // Capture key presses (for special keys)
        document.addEventListener('keydown', (event) => {
            if (this.isRecording && this.isSpecialKey(event)) {
                this.recordAction('keydown', event.target, event);
            }
        }, true);

        // Capture hover for interactive elements
        document.addEventListener('mouseover', (event) => {
            if (this.isRecording && this.isInteractiveElement(event.target)) {
                // Only record hover if it's a meaningful interaction
                if (event.target.matches('button, a, [role="button"], [onclick]')) {
                    this.recordAction('hover', event.target, event);
                }
            }
        }, true);

        // Capture select changes
        document.addEventListener('change', (event) => {
            if (this.isRecording && event.target.matches('select, input[type="checkbox"], input[type="radio"]')) {
                this.recordAction('change', event.target, event);
                this.highlightElement(event.target);
            }
        }, true);
    }

    handleMessage(message, sender, sendResponse) {
        switch (message.type) {
            case 'START_RECORDING':
                this.startRecording();
                sendResponse({ success: true });
                break;
                
            case 'STOP_RECORDING':
                this.stopRecording();
                sendResponse({ success: true, actions: this.recordedActions });
                break;
                
            case 'GET_RECORDING_STATUS':
                sendResponse({ 
                    success: true, 
                    isRecording: this.isRecording,
                    actionCount: this.recordedActions.length 
                });
                break;
                
            case 'CLEAR_RECORDING':
                this.clearRecording();
                sendResponse({ success: true });
                break;
                
            default:
                sendResponse({ success: false, error: 'Unknown message type' });
        }
    }

    startRecording() {
        this.isRecording = true;
        this.recordedActions = [];
        this.actionCounter = 0;
        
        // Show recording indicator
        this.showRecordingIndicator();
        
        // Notify popup
        this.notifyPopup('RECORDING_STATUS', { isRecording: true });
        
        console.log('Recording started on:', window.location.href);
    }

    stopRecording() {
        this.isRecording = false;
        
        // Hide recording indicator
        this.hideRecordingIndicator();
        
        // Remove any highlights
        this.removeHighlight();
        
        // Notify popup with final actions
        this.notifyPopup('RECORDING_STATUS', { 
            isRecording: false, 
            actions: this.recordedActions 
        });
        
        console.log('Recording stopped. Total actions:', this.recordedActions.length);
    }

    clearRecording() {
        this.recordedActions = [];
        this.actionCounter = 0;
        this.removeHighlight();
    }

    recordAction(type, element, event) {
        if (!this.isRecording) return;

        const action = {
            id: ++this.actionCounter,
            type: type,
            timestamp: Date.now(),
            url: window.location.href,
            element: this.getElementInfo(element),
            selector: this.generateBestSelector(element),
            value: this.getElementValue(element, type),
            coordinates: event ? { x: event.clientX, y: event.clientY } : null,
            viewport: { width: window.innerWidth, height: window.innerHeight },
            eventDetails: this.getEventDetails(event, type)
        };

        this.recordedActions.push(action);
        
        // Send action to popup immediately
        this.notifyPopup('ACTION_RECORDED', { action });
        
        console.log(`Action ${this.actionCounter} recorded:`, action);
    }

    getElementInfo(element) {
        return {
            tagName: element.tagName.toLowerCase(),
            id: element.id || null,
            className: element.className || null,
            text: this.getElementText(element),
            attributes: this.getRelevantAttributes(element),
            position: this.getElementPosition(element)
        };
    }

    getElementText(element) {
        // Get visible text content, limited to first 100 characters
        const text = element.textContent?.trim() || '';
        return text.length > 100 ? text.substring(0, 100) + '...' : text;
    }

    getRelevantAttributes(element) {
        const relevantAttrs = ['type', 'name', 'placeholder', 'aria-label', 'title', 'role', 'data-testid'];
        const attrs = {};
        
        relevantAttrs.forEach(attr => {
            const value = element.getAttribute(attr);
            if (value) attrs[attr] = value;
        });
        
        return attrs;
    }

    getElementPosition(element) {
        const rect = element.getBoundingClientRect();
        return {
            x: Math.round(rect.left),
            y: Math.round(rect.top),
            width: Math.round(rect.width),
            height: Math.round(rect.height)
        };
    }

    getElementValue(element, actionType) {
        switch (actionType) {
            case 'input':
                return element.value || '';
            case 'change':
                if (element.type === 'checkbox' || element.type === 'radio') {
                    return element.checked;
                } else if (element.tagName.toLowerCase() === 'select') {
                    return element.value;
                }
                return element.value || '';
            case 'click':
                return element.textContent?.trim() || '';
            default:
                return element.value || element.textContent?.trim() || '';
        }
    }

    getEventDetails(event, type) {
        const details = { type };
        
        switch (type) {
            case 'keydown':
                details.key = event.key;
                details.code = event.code;
                details.ctrlKey = event.ctrlKey;
                details.shiftKey = event.shiftKey;
                details.altKey = event.altKey;
                break;
            case 'click':
                details.button = event.button;
                details.ctrlKey = event.ctrlKey;
                details.shiftKey = event.shiftKey;
                break;
            case 'change':
                details.value = event.target.value;
                break;
        }
        
        return details;
    }

    generateBestSelector(element) {
        // Generate multiple selector strategies and return the best one
        const selectors = [];
        
        // ID selector (highest priority)
        if (element.id) {
            selectors.push({
                type: 'id',
                value: `#${element.id}`,
                confidence: 0.9
            });
        }
        
        // Data-testid selector
        const testId = element.getAttribute('data-testid');
        if (testId) {
            selectors.push({
                type: 'data-testid',
                value: `[data-testid="${testId}"]`,
                confidence: 0.85
            });
        }
        
        // Name attribute selector
        const name = element.getAttribute('name');
        if (name) {
            selectors.push({
                type: 'name',
                value: `[name="${name}"]`,
                confidence: 0.8
            });
        }
        
        // Aria-label selector
        const ariaLabel = element.getAttribute('aria-label');
        if (ariaLabel) {
            selectors.push({
                type: 'aria-label',
                value: `[aria-label="${ariaLabel}"]`,
                confidence: 0.75
            });
        }
        
        // Class selector (if unique enough)
        if (element.className && typeof element.className === 'string') {
            const classes = element.className.trim().split(/\s+/);
            if (classes.length <= 3) {
                selectors.push({
                    type: 'class',
                    value: '.' + classes.join('.'),
                    confidence: 0.6
                });
            }
        }
        
        // Text-based selector for buttons and links
        if (element.matches('button, a, [role="button"]')) {
            const text = this.getElementText(element);
            if (text && text.length < 50) {
                selectors.push({
                    type: 'text',
                    value: `${element.tagName.toLowerCase()}:has-text("${text}")`,
                    confidence: 0.7
                });
            }
        }
        
        // CSS path selector (fallback)
        selectors.push({
            type: 'css-path',
            value: this.generateCSSPath(element),
            confidence: 0.4
        });
        
        // Return the selector with highest confidence
        const bestSelector = selectors.sort((a, b) => b.confidence - a.confidence)[0];
        return bestSelector ? bestSelector.value : element.tagName.toLowerCase();
    }

    generateCSSPath(element) {
        const path = [];
        while (element && element.nodeType === Node.ELEMENT_NODE) {
            let selector = element.tagName.toLowerCase();
            
            if (element.id) {
                selector += `#${element.id}`;
                path.unshift(selector);
                break;
            } else {
                let sibling = element;
                let nth = 1;
                while (sibling = sibling.previousElementSibling) {
                    if (sibling.tagName.toLowerCase() === selector) nth++;
                }
                if (nth !== 1) selector += `:nth-of-type(${nth})`;
            }
            
            path.unshift(selector);
            element = element.parentNode;
        }
        
        return path.join(' > ');
    }

    highlightElement(element) {
        this.removeHighlight();
        
        const rect = element.getBoundingClientRect();
        const highlight = document.createElement('div');
        highlight.className = 'playwright-recorder-highlight';
        highlight.style.cssText = `
            position: fixed;
            top: ${rect.top}px;
            left: ${rect.left}px;
            width: ${rect.width}px;
            height: ${rect.height}px;
            border: 2px solid #ff4444;
            background: rgba(255, 68, 68, 0.1);
            pointer-events: none;
            z-index: 999998;
            box-sizing: border-box;
            border-radius: 3px;
            animation: pulse 0.5s ease-in-out;
        `;
        
        this.overlayContainer.appendChild(highlight);
        this.highlightedElement = highlight;
        
        // Auto-remove highlight after 2 seconds
        setTimeout(() => this.removeHighlight(), 2000);
    }

    removeHighlight() {
        if (this.highlightedElement) {
            this.highlightedElement.remove();
            this.highlightedElement = null;
        }
    }

    removeHighlights() {
        // Remove current highlight
        this.removeHighlight();
        // Hide recording indicator
        this.hideRecordingIndicator();
    }

    showRecordingIndicator() {
        // Remove existing indicator
        this.hideRecordingIndicator();
        
        const indicator = document.createElement('div');
        indicator.id = 'playwright-recording-indicator';
        indicator.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            background: #ff4444;
            color: white;
            padding: 10px 15px;
            border-radius: 20px;
            font-family: Arial, sans-serif;
            font-size: 14px;
            font-weight: bold;
            z-index: 999999;
            box-shadow: 0 4px 12px rgba(0,0,0,0.3);
            animation: recordingPulse 2s infinite;
            pointer-events: none;
        `;
        indicator.innerHTML = '🔴 Recording...';
        
        document.body.appendChild(indicator);
    }

    hideRecordingIndicator() {
        const indicator = document.getElementById('playwright-recording-indicator');
        if (indicator) {
            indicator.remove();
        }
    }

    isInputElement(element) {
        return element.matches('input, textarea, [contenteditable="true"]');
    }

    isInteractiveElement(element) {
        return element.matches('button, a, input, select, textarea, [role="button"], [onclick], [tabindex]');
    }

    isSpecialKey(event) {
        const specialKeys = ['Enter', 'Tab', 'Escape', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
        return specialKeys.includes(event.key) || event.ctrlKey || event.altKey;
    }

    notifyPopup(type, data) {
        try {
            // Check if chrome.runtime is available and extension context is valid
            if (!chrome.runtime || !chrome.runtime.sendMessage) {
                console.log('Chrome runtime not available, extension context may be invalidated');
                return;
            }

            chrome.runtime.sendMessage({
                type: type,
                data: data,
                timestamp: Date.now()
            }).catch(error => {
                // Handle extension context invalidation
                if (error.message.includes('Extension context invalidated')) {
                    console.log('Extension context invalidated - stopping recording');
                    this.isRecording = false;
                    this.removeHighlights();
                    return;
                }
                // Popup might not be open, that's okay
                console.log('Could not send message to popup:', error.message);
            });
        } catch (error) {
            console.log('Error in notifyPopup:', error.message);
            // If extension context is invalidated, stop recording
            if (error.message.includes('Extension context invalidated')) {
                this.isRecording = false;
                this.removeHighlights();
            }
        }
    }
}

// Initialize content script when DOM is ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
        new PlaywrightRecorderContentScript();
    });
} else {
    new PlaywrightRecorderContentScript();
}

// Add CSS animations
const style = document.createElement('style');
style.textContent = `
    @keyframes pulse {
        0% { transform: scale(1); opacity: 1; }
        50% { transform: scale(1.05); opacity: 0.7; }
        100% { transform: scale(1); opacity: 1; }
    }
    
    @keyframes recordingPulse {
        0% { opacity: 1; }
        50% { opacity: 0.6; }
        100% { opacity: 1; }
    }
`;
document.head.appendChild(style);