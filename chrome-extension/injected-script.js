// Injected script for AI Playwright Testing Suite
// This script runs in the page context and can access the page's JavaScript environment

(function() {
    'use strict';

    // Prevent multiple injections
    if (window.aiPlaywrightInjected) {
        return;
    }
    window.aiPlaywrightInjected = true;

    // Create a bridge object that will be accessible from the page context for testing
    window.PlaywrightExtensionContentScript = {
        isExtensionLoaded: true,
        isInspectionMode: false,
        isRecording: false,
        
        // Mock methods for testing purposes
        toggleInspectionMode: function() {
            this.isInspectionMode = !this.isInspectionMode;
            console.log('Inspection mode toggled:', this.isInspectionMode);
            window.postMessage({ type: 'PLAYWRIGHT_TOGGLE_INSPECTION', active: this.isInspectionMode }, '*');
            return this.isInspectionMode;
        },
        
        highlightElement: function(element) {
            console.log('Element highlighted:', element);
            window.postMessage({ type: 'PLAYWRIGHT_HIGHLIGHT_ELEMENT', element: element }, '*');
            return true;
        },
        
        toggleRecording: function() {
            this.isRecording = !this.isRecording;
            console.log('Recording toggled:', this.isRecording);
            window.postMessage({ type: this.isRecording ? 'PLAYWRIGHT_START_RECORDING' : 'PLAYWRIGHT_STOP_RECORDING' }, '*');
            return this.isRecording;
        },
        
        startRecording: function() {
            this.isRecording = true;
            console.log('Recording started');
            window.postMessage({ type: 'PLAYWRIGHT_START_RECORDING' }, '*');
            return true;
        },
        
        stopRecording: function() {
            this.isRecording = false;
            console.log('Recording stopped');
            window.postMessage({ type: 'PLAYWRIGHT_STOP_RECORDING' }, '*');
            return true;
        },
        
        inspectElement: function(element) {
            console.log('Element inspected:', element);
            window.postMessage({ type: 'PLAYWRIGHT_INSPECT_ELEMENT', element: element }, '*');
            return true;
        }
    };

    console.log('Playwright Extension injected script loaded with bridge');

    class AIPlaywrightInjector {
        constructor() {
            this.isRecording = false;
            this.recordedActions = [];
            this.pageElements = new Map();
            this.eventListeners = new Map();
            this.originalMethods = new Map();
            
            this.initializeEventCapture();
            this.setupMessageListener();
        }

        initializeEventCapture() {
            // Store original methods for restoration
            this.originalMethods.set('addEventListener', EventTarget.prototype.addEventListener);
            this.originalMethods.set('removeEventListener', EventTarget.prototype.removeEventListener);
            this.originalMethods.set('click', HTMLElement.prototype.click);
            this.originalMethods.set('focus', HTMLElement.prototype.focus);
            this.originalMethods.set('blur', HTMLElement.prototype.blur);

            // Override addEventListener to capture dynamic event listeners
            const originalAddEventListener = EventTarget.prototype.addEventListener;
            EventTarget.prototype.addEventListener = function(type, listener, options) {
                // Call original method
                originalAddEventListener.call(this, type, listener, options);
                
                // Track the listener for analysis
                if (this instanceof Element) {
                    const elementId = this.getAttribute('data-ai-playwright-id') || this.tagName + '_' + Date.now();
                    if (!this.getAttribute('data-ai-playwright-id')) {
                        this.setAttribute('data-ai-playwright-id', elementId);
                    }
                    
                    if (!window.aiPlaywright.eventListeners.has(elementId)) {
                        window.aiPlaywright.eventListeners.set(elementId, []);
                    }
                    window.aiPlaywright.eventListeners.get(elementId).push({
                        type,
                        listener: listener.toString(),
                        options
                    });
                }
            };
        }

        setupMessageListener() {
            // Listen for messages from content script
            window.addEventListener('message', (event) => {
                if (event.source !== window || !event.data.type || !event.data.type.startsWith('AI_PLAYWRIGHT_')) {
                    return;
                }

                this.handleMessage(event.data);
            });
        }

        handleMessage(message) {
            switch (message.type) {
                case 'AI_PLAYWRIGHT_START_RECORDING':
                    this.startRecording();
                    break;
                case 'AI_PLAYWRIGHT_STOP_RECORDING':
                    this.stopRecording();
                    break;
                case 'AI_PLAYWRIGHT_GET_ELEMENTS':
                    this.discoverElements();
                    break;
                case 'AI_PLAYWRIGHT_ANALYZE_ELEMENT':
                    this.analyzeElement(message.selector);
                    break;
                case 'AI_PLAYWRIGHT_GET_PAGE_INFO':
                    this.getPageInfo();
                    break;
            }
        }

        startRecording() {
            if (this.isRecording) return;
            
            this.isRecording = true;
            this.recordedActions = [];
            
            // Add event listeners for various user interactions
            this.addRecordingListeners();
            
            this.postMessage({
                type: 'AI_PLAYWRIGHT_RECORDING_STARTED',
                timestamp: Date.now()
            });
        }

        stopRecording() {
            if (!this.isRecording) return;
            
            this.isRecording = false;
            this.removeRecordingListeners();
            
            this.postMessage({
                type: 'AI_PLAYWRIGHT_RECORDING_STOPPED',
                actions: this.recordedActions,
                timestamp: Date.now()
            });
        }

        addRecordingListeners() {
            const events = [
                'click', 'dblclick', 'mousedown', 'mouseup',
                'keydown', 'keyup', 'input', 'change',
                'focus', 'blur', 'submit', 'scroll'
            ];

            events.forEach(eventType => {
                const listener = (event) => this.recordEvent(event);
                document.addEventListener(eventType, listener, true);
                this.eventListeners.set(eventType, listener);
            });

            // Special handling for form submissions
            document.addEventListener('submit', (event) => {
                this.recordFormSubmission(event);
            }, true);

            // Monitor navigation events
            const originalPushState = history.pushState;
            const originalReplaceState = history.replaceState;
            
            history.pushState = function(...args) {
                window.aiPlaywright.recordNavigation('pushState', args[2]);
                return originalPushState.apply(this, args);
            };
            
            history.replaceState = function(...args) {
                window.aiPlaywright.recordNavigation('replaceState', args[2]);
                return originalReplaceState.apply(this, args);
            };

            window.addEventListener('popstate', (event) => {
                this.recordNavigation('popstate', window.location.href);
            });
        }

        removeRecordingListeners() {
            this.eventListeners.forEach((listener, eventType) => {
                document.removeEventListener(eventType, listener, true);
            });
            this.eventListeners.clear();

            // Restore original history methods
            if (this.originalMethods.has('pushState')) {
                history.pushState = this.originalMethods.get('pushState');
            }
            if (this.originalMethods.has('replaceState')) {
                history.replaceState = this.originalMethods.get('replaceState');
            }
        }

        recordEvent(event) {
            if (!this.isRecording || !event.target) return;

            const element = event.target;
            const elementInfo = this.getElementInfo(element);
            
            const action = {
                type: event.type,
                timestamp: Date.now(),
                element: elementInfo,
                coordinates: {
                    x: event.clientX || 0,
                    y: event.clientY || 0
                },
                modifiers: {
                    ctrl: event.ctrlKey,
                    shift: event.shiftKey,
                    alt: event.altKey,
                    meta: event.metaKey
                }
            };

            // Add specific data based on event type
            switch (event.type) {
                case 'input':
                case 'change':
                    action.value = element.value;
                    action.inputType = event.inputType;
                    break;
                case 'keydown':
                case 'keyup':
                    action.key = event.key;
                    action.code = event.code;
                    action.keyCode = event.keyCode;
                    break;
                case 'scroll':
                    action.scrollTop = element.scrollTop;
                    action.scrollLeft = element.scrollLeft;
                    break;
            }

            this.recordedActions.push(action);
            
            // Send real-time update
            this.postMessage({
                type: 'AI_PLAYWRIGHT_ACTION_RECORDED',
                action: action
            });
        }

        recordFormSubmission(event) {
            const form = event.target;
            const formData = new FormData(form);
            const data = {};
            
            for (let [key, value] of formData.entries()) {
                data[key] = value;
            }

            const action = {
                type: 'submit',
                timestamp: Date.now(),
                element: this.getElementInfo(form),
                formData: data,
                action: form.action,
                method: form.method
            };

            this.recordedActions.push(action);
            
            this.postMessage({
                type: 'AI_PLAYWRIGHT_FORM_SUBMITTED',
                action: action
            });
        }

        recordNavigation(type, url) {
            const action = {
                type: 'navigation',
                subType: type,
                timestamp: Date.now(),
                url: url,
                title: document.title
            };

            this.recordedActions.push(action);
            
            this.postMessage({
                type: 'AI_PLAYWRIGHT_NAVIGATION_RECORDED',
                action: action
            });
        }

        discoverElements() {
            const elements = [];
            const interactiveSelectors = [
                'button', 'input', 'select', 'textarea', 'a[href]',
                '[onclick]', '[onchange]', '[onsubmit]', '[role="button"]',
                '[tabindex]', 'form', '[contenteditable]'
            ];

            interactiveSelectors.forEach(selector => {
                document.querySelectorAll(selector).forEach(element => {
                    if (this.isElementVisible(element)) {
                        elements.push(this.getElementInfo(element));
                    }
                });
            });

            // Also find elements with event listeners
            document.querySelectorAll('*').forEach(element => {
                if (this.hasEventListeners(element) && this.isElementVisible(element)) {
                    const info = this.getElementInfo(element);
                    if (!elements.find(e => e.selector === info.selector)) {
                        elements.push(info);
                    }
                }
            });

            this.postMessage({
                type: 'AI_PLAYWRIGHT_ELEMENTS_DISCOVERED',
                elements: elements,
                count: elements.length
            });
        }

        getElementInfo(element) {
            const rect = element.getBoundingClientRect();
            const computedStyle = window.getComputedStyle(element);
            
            return {
                tagName: element.tagName.toLowerCase(),
                id: element.id,
                className: element.className,
                text: this.getElementText(element),
                value: element.value || '',
                type: element.type || '',
                name: element.name || '',
                placeholder: element.placeholder || '',
                href: element.href || '',
                src: element.src || '',
                alt: element.alt || '',
                title: element.title || '',
                role: element.getAttribute('role') || '',
                ariaLabel: element.getAttribute('aria-label') || '',
                dataTestId: element.getAttribute('data-testid') || element.getAttribute('data-test-id') || '',
                selector: this.generateSelector(element),
                xpath: this.generateXPath(element),
                cssSelector: this.generateCSSSelector(element),
                position: {
                    x: rect.left,
                    y: rect.top,
                    width: rect.width,
                    height: rect.height
                },
                styles: {
                    display: computedStyle.display,
                    visibility: computedStyle.visibility,
                    opacity: computedStyle.opacity,
                    zIndex: computedStyle.zIndex
                },
                attributes: this.getElementAttributes(element),
                eventListeners: this.getElementEventListeners(element),
                isVisible: this.isElementVisible(element),
                isInteractive: this.isElementInteractive(element)
            };
        }

        getElementText(element) {
            // Get visible text content, excluding hidden elements
            let text = '';
            
            if (element.tagName === 'INPUT' || element.tagName === 'TEXTAREA') {
                text = element.value || element.placeholder;
            } else {
                text = element.textContent || element.innerText || '';
            }
            
            return text.trim().substring(0, 100); // Limit text length
        }

        generateSelector(element) {
            // Generate multiple selector strategies
            const selectors = [];
            
            // ID selector (highest priority)
            if (element.id) {
                selectors.push(`#${element.id}`);
            }
            
            // Data test attributes
            const testId = element.getAttribute('data-testid') || element.getAttribute('data-test-id');
            if (testId) {
                selectors.push(`[data-testid="${testId}"]`);
            }
            
            // Name attribute for form elements
            if (element.name) {
                selectors.push(`[name="${element.name}"]`);
            }
            
            // Aria-label
            if (element.getAttribute('aria-label')) {
                selectors.push(`[aria-label="${element.getAttribute('aria-label')}"]`);
            }
            
            // Text-based selectors for buttons and links
            if (['button', 'a'].includes(element.tagName.toLowerCase())) {
                const text = this.getElementText(element);
                if (text) {
                    selectors.push(`${element.tagName.toLowerCase()}:has-text("${text}")`);
                }
            }
            
            // CSS selector as fallback
            selectors.push(this.generateCSSSelector(element));
            
            return selectors[0]; // Return the best selector
        }

        generateCSSSelector(element) {
            if (element.id) {
                return `#${element.id}`;
            }
            
            const path = [];
            let current = element;
            
            while (current && current.nodeType === Node.ELEMENT_NODE) {
                let selector = current.tagName.toLowerCase();
                
                if (current.className) {
                    const classes = current.className.split(/\s+/).filter(c => c && !c.startsWith('ai-playwright'));
                    if (classes.length > 0) {
                        selector += '.' + classes.join('.');
                    }
                }
                
                // Add nth-child if needed for uniqueness
                const siblings = Array.from(current.parentNode?.children || [])
                    .filter(sibling => sibling.tagName === current.tagName);
                
                if (siblings.length > 1) {
                    const index = siblings.indexOf(current) + 1;
                    selector += `:nth-child(${index})`;
                }
                
                path.unshift(selector);
                current = current.parentElement;
                
                // Stop at body or if we have a unique selector
                if (!current || current.tagName === 'BODY' || path.length > 5) {
                    break;
                }
            }
            
            return path.join(' > ');
        }

        generateXPath(element) {
            if (element.id) {
                return `//*[@id="${element.id}"]`;
            }
            
            const path = [];
            let current = element;
            
            while (current && current.nodeType === Node.ELEMENT_NODE) {
                const tagName = current.tagName.toLowerCase();
                const siblings = Array.from(current.parentNode?.children || [])
                    .filter(sibling => sibling.tagName === current.tagName);
                
                let selector = tagName;
                if (siblings.length > 1) {
                    const index = siblings.indexOf(current) + 1;
                    selector += `[${index}]`;
                }
                
                path.unshift(selector);
                current = current.parentElement;
                
                if (!current || current.tagName === 'BODY') {
                    break;
                }
            }
            
            return '//' + path.join('/');
        }

        getElementAttributes(element) {
            const attributes = {};
            for (let attr of element.attributes) {
                attributes[attr.name] = attr.value;
            }
            return attributes;
        }

        getElementEventListeners(element) {
            const elementId = element.getAttribute('data-ai-playwright-id');
            return elementId ? this.eventListeners.get(elementId) || [] : [];
        }

        isElementVisible(element) {
            const rect = element.getBoundingClientRect();
            const style = window.getComputedStyle(element);
            
            return rect.width > 0 && 
                   rect.height > 0 && 
                   style.display !== 'none' && 
                   style.visibility !== 'hidden' && 
                   style.opacity !== '0';
        }

        isElementInteractive(element) {
            const interactiveTags = ['button', 'input', 'select', 'textarea', 'a'];
            const interactiveRoles = ['button', 'link', 'textbox', 'checkbox', 'radio'];
            
            return interactiveTags.includes(element.tagName.toLowerCase()) ||
                   interactiveRoles.includes(element.getAttribute('role')) ||
                   element.hasAttribute('onclick') ||
                   element.hasAttribute('tabindex') ||
                   element.contentEditable === 'true';
        }

        hasEventListeners(element) {
            // Check for common event attributes
            const eventAttributes = [
                'onclick', 'onchange', 'onsubmit', 'onkeydown', 'onkeyup',
                'onmousedown', 'onmouseup', 'onfocus', 'onblur'
            ];
            
            return eventAttributes.some(attr => element.hasAttribute(attr)) ||
                   this.getElementEventListeners(element).length > 0;
        }

        analyzeElement(selector) {
            try {
                const element = document.querySelector(selector);
                if (!element) {
                    this.postMessage({
                        type: 'AI_PLAYWRIGHT_ELEMENT_ANALYSIS',
                        error: 'Element not found'
                    });
                    return;
                }

                const analysis = {
                    element: this.getElementInfo(element),
                    selectorStrength: this.analyzeSelectorStrength(element),
                    accessibility: this.analyzeAccessibility(element),
                    performance: this.analyzePerformance(element),
                    recommendations: this.generateRecommendations(element)
                };

                this.postMessage({
                    type: 'AI_PLAYWRIGHT_ELEMENT_ANALYSIS',
                    analysis: analysis
                });
            } catch (error) {
                this.postMessage({
                    type: 'AI_PLAYWRIGHT_ELEMENT_ANALYSIS',
                    error: error.message
                });
            }
        }

        analyzeSelectorStrength(element) {
            let score = 0;
            const factors = [];

            // ID selector (strongest)
            if (element.id) {
                score += 50;
                factors.push('Has unique ID');
            }

            // Data test attributes
            if (element.getAttribute('data-testid') || element.getAttribute('data-test-id')) {
                score += 40;
                factors.push('Has test ID attribute');
            }

            // Name attribute
            if (element.name) {
                score += 30;
                factors.push('Has name attribute');
            }

            // Aria-label
            if (element.getAttribute('aria-label')) {
                score += 25;
                factors.push('Has aria-label');
            }

            // Stable classes (not generated)
            const classes = element.className.split(/\s+/).filter(c => 
                c && !c.match(/^(css-|sc-|emotion-|jss)/));
            if (classes.length > 0) {
                score += 20;
                factors.push('Has semantic CSS classes');
            }

            return {
                score: Math.min(score, 100),
                strength: score >= 70 ? 'strong' : score >= 40 ? 'medium' : 'weak',
                factors: factors
            };
        }

        analyzeAccessibility(element) {
            const issues = [];
            const recommendations = [];

            // Check for missing alt text on images
            if (element.tagName === 'IMG' && !element.alt) {
                issues.push('Missing alt attribute');
                recommendations.push('Add descriptive alt text');
            }

            // Check for missing labels on form elements
            if (['INPUT', 'SELECT', 'TEXTAREA'].includes(element.tagName)) {
                const hasLabel = element.labels && element.labels.length > 0;
                const hasAriaLabel = element.getAttribute('aria-label');
                const hasAriaLabelledBy = element.getAttribute('aria-labelledby');
                
                if (!hasLabel && !hasAriaLabel && !hasAriaLabelledBy) {
                    issues.push('Missing label or aria-label');
                    recommendations.push('Add proper labeling for screen readers');
                }
            }

            // Check for interactive elements without proper roles
            if (this.isElementInteractive(element) && !element.getAttribute('role')) {
                const implicitRole = this.getImplicitRole(element);
                if (!implicitRole) {
                    issues.push('Interactive element without role');
                    recommendations.push('Add appropriate ARIA role');
                }
            }

            return {
                issues: issues,
                recommendations: recommendations,
                score: Math.max(0, 100 - (issues.length * 20))
            };
        }

        analyzePerformance(element) {
            const rect = element.getBoundingClientRect();
            const style = window.getComputedStyle(element);
            const issues = [];

            // Check for potential layout thrashing
            if (style.position === 'fixed' || style.position === 'sticky') {
                issues.push('Fixed/sticky positioning may affect performance');
            }

            // Check for expensive CSS properties
            if (style.filter && style.filter !== 'none') {
                issues.push('CSS filters may impact performance');
            }

            if (style.transform && style.transform !== 'none') {
                issues.push('CSS transforms detected (generally good for performance)');
            }

            return {
                issues: issues,
                renderingCost: this.estimateRenderingCost(element),
                recommendations: this.getPerformanceRecommendations(element)
            };
        }

        estimateRenderingCost(element) {
            const rect = element.getBoundingClientRect();
            const area = rect.width * rect.height;
            const children = element.children.length;
            
            // Simple heuristic for rendering cost
            let cost = 1;
            if (area > 100000) cost += 2; // Large elements
            if (children > 10) cost += 1; // Many children
            
            return Math.min(cost, 5);
        }

        getPerformanceRecommendations(element) {
            const recommendations = [];
            const style = window.getComputedStyle(element);
            
            if (element.children.length > 20) {
                recommendations.push('Consider virtualization for large lists');
            }
            
            if (style.boxShadow && style.boxShadow !== 'none') {
                recommendations.push('Box shadows can be expensive; consider alternatives');
            }
            
            return recommendations;
        }

        generateRecommendations(element) {
            const recommendations = [];
            
            // Selector recommendations
            if (!element.id && !element.getAttribute('data-testid')) {
                recommendations.push('Add a unique ID or data-testid for reliable selection');
            }
            
            // Accessibility recommendations
            if (this.isElementInteractive(element) && !element.getAttribute('aria-label')) {
                recommendations.push('Add aria-label for better accessibility');
            }
            
            // Performance recommendations
            const rect = element.getBoundingClientRect();
            if (rect.width * rect.height > 500000) {
                recommendations.push('Large element detected; consider optimization');
            }
            
            return recommendations;
        }

        getImplicitRole(element) {
            const tagRoles = {
                'button': 'button',
                'a': 'link',
                'input': 'textbox',
                'select': 'combobox',
                'textarea': 'textbox'
            };
            
            return tagRoles[element.tagName.toLowerCase()];
        }

        getPageInfo() {
            const info = {
                url: window.location.href,
                title: document.title,
                domain: window.location.hostname,
                protocol: window.location.protocol,
                viewport: {
                    width: window.innerWidth,
                    height: window.innerHeight
                },
                scroll: {
                    x: window.scrollX,
                    y: window.scrollY
                },
                readyState: document.readyState,
                elementCount: document.querySelectorAll('*').length,
                interactiveElementCount: document.querySelectorAll('button, input, select, textarea, a[href], [onclick], [role="button"]').length,
                hasFrames: window.frames.length > 0,
                userAgent: navigator.userAgent,
                timestamp: Date.now()
            };

            this.postMessage({
                type: 'AI_PLAYWRIGHT_PAGE_INFO',
                info: info
            });
        }

        postMessage(data) {
            window.postMessage(data, '*');
        }
    }

    // Initialize the injector
    window.aiPlaywright = new AIPlaywrightInjector();

    // Expose some methods globally for debugging
    window.aiPlaywrightDebug = {
        getElements: () => window.aiPlaywright.discoverElements(),
        getPageInfo: () => window.aiPlaywright.getPageInfo(),
        analyzeElement: (selector) => window.aiPlaywright.analyzeElement(selector),
        getRecordedActions: () => window.aiPlaywright.recordedActions
    };

})();