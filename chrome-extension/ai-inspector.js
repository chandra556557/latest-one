// AI Inspector Module for Chrome Extension
// Integrates with the existing AI Element Inspector functionality

class AIInspector {
    constructor() {
        this.backendUrl = 'http://localhost:3001';
        this.isConnected = false;
        this.elementCache = new Map();
        this.selectorStrategies = [
            'id', 'dataTestId', 'ariaLabel', 'text', 'css', 'xpath'
        ];
        
        this.initializeConnection();
    }

    async initializeConnection() {
        try {
            const response = await fetch(`${this.backendUrl}/api/health`);
            if (response.ok) {
                this.isConnected = true;
                console.log('AI Inspector connected to backend');
            }
        } catch (error) {
            console.warn('AI Inspector backend not available:', error);
            this.isConnected = false;
        }
    }

    // Element Analysis Methods
    async analyzeElement(element) {
        const elementInfo = this.extractElementInfo(element);
        const selectors = this.generateSelectors(element);
        const aiAnalysis = await this.performAIAnalysis(elementInfo);
        
        return {
            element: elementInfo,
            selectors: selectors,
            aiAnalysis: aiAnalysis,
            recommendations: this.generateRecommendations(elementInfo, selectors)
        };
    }

    extractElementInfo(element) {
        const rect = element.getBoundingClientRect();
        const computedStyle = window.getComputedStyle(element);
        
        return {
            tagName: element.tagName.toLowerCase(),
            id: element.id || '',
            className: element.className || '',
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
            ariaLabelledBy: element.getAttribute('aria-labelledby') || '',
            dataTestId: element.getAttribute('data-testid') || element.getAttribute('data-test-id') || '',
            position: {
                x: Math.round(rect.left),
                y: Math.round(rect.top),
                width: Math.round(rect.width),
                height: Math.round(rect.height)
            },
            styles: {
                display: computedStyle.display,
                visibility: computedStyle.visibility,
                opacity: computedStyle.opacity,
                zIndex: computedStyle.zIndex,
                position: computedStyle.position
            },
            attributes: this.getAllAttributes(element),
            isVisible: this.isElementVisible(element),
            isInteractive: this.isElementInteractive(element),
            hasEventListeners: this.hasEventListeners(element),
            parentInfo: this.getParentInfo(element),
            childrenCount: element.children.length,
            siblingIndex: this.getSiblingIndex(element)
        };
    }

    generateSelectors(element) {
        const selectors = {};
        
        // ID Selector (highest priority)
        if (element.id) {
            selectors.id = {
                selector: `#${element.id}`,
                strength: 'strong',
                priority: 1
            };
        }
        
        // Data Test ID
        const testId = element.getAttribute('data-testid') || element.getAttribute('data-test-id');
        if (testId) {
            selectors.dataTestId = {
                selector: `[data-testid="${testId}"]`,
                strength: 'strong',
                priority: 2
            };
        }
        
        // Name attribute
        if (element.name) {
            selectors.name = {
                selector: `[name="${element.name}"]`,
                strength: 'medium',
                priority: 3
            };
        }
        
        // Aria Label
        if (element.getAttribute('aria-label')) {
            selectors.ariaLabel = {
                selector: `[aria-label="${element.getAttribute('aria-label')}"]`,
                strength: 'medium',
                priority: 4
            };
        }
        
        // Text-based selectors
        const text = this.getElementText(element);
        if (text && text.length > 0 && text.length < 50) {
            if (element.tagName.toLowerCase() === 'button') {
                selectors.buttonText = {
                    selector: `button:has-text("${text}")`,
                    playwrightSelector: `button >> text="${text}"`,
                    strength: 'medium',
                    priority: 5
                };
            } else if (element.tagName.toLowerCase() === 'a') {
                selectors.linkText = {
                    selector: `a:has-text("${text}")`,
                    playwrightSelector: `a >> text="${text}"`,
                    strength: 'medium',
                    priority: 6
                };
            }
        }
        
        // CSS Selector
        selectors.css = {
            selector: this.generateCSSSelector(element),
            strength: this.evaluateCSSStrength(element),
            priority: 7
        };
        
        // XPath
        selectors.xpath = {
            selector: this.generateXPath(element),
            strength: 'weak',
            priority: 8
        };
        
        // Playwright-specific selectors
        selectors.playwright = this.generatePlaywrightSelectors(element);
        
        return selectors;
    }

    generatePlaywrightSelectors(element) {
        const selectors = {};
        
        // Role-based selectors
        const role = element.getAttribute('role') || this.getImplicitRole(element);
        if (role) {
            const name = element.getAttribute('aria-label') || this.getElementText(element);
            if (name) {
                selectors.role = {
                    selector: `role=${role}[name="${name}"]`,
                    strength: 'strong',
                    priority: 2
                };
            }
        }
        
        // Label selectors for form elements
        if (['input', 'select', 'textarea'].includes(element.tagName.toLowerCase())) {
            const label = this.getAssociatedLabel(element);
            if (label) {
                selectors.label = {
                    selector: `label=${label}`,
                    strength: 'strong',
                    priority: 3
                };
            }
        }
        
        // Placeholder selector
        if (element.placeholder) {
            selectors.placeholder = {
                selector: `placeholder=${element.placeholder}`,
                strength: 'medium',
                priority: 4
            };
        }
        
        return selectors;
    }

    async performAIAnalysis(elementInfo) {
        if (!this.isConnected) {
            return this.performLocalAIAnalysis(elementInfo);
        }
        
        try {
            const response = await fetch(`${this.backendUrl}/api/ai/analyze-element`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ element: elementInfo })
            });
            
            if (response.ok) {
                return await response.json();
            }
        } catch (error) {
            console.warn('Backend AI analysis failed, using local analysis:', error);
        }
        
        return this.performLocalAIAnalysis(elementInfo);
    }

    performLocalAIAnalysis(elementInfo) {
        // Local AI-like analysis using heuristics
        const analysis = {
            elementType: this.classifyElementType(elementInfo),
            interactionType: this.determineInteractionType(elementInfo),
            stability: this.assessStability(elementInfo),
            accessibility: this.assessAccessibility(elementInfo),
            testability: this.assessTestability(elementInfo),
            recommendations: []
        };
        
        // Generate recommendations based on analysis
        if (analysis.stability < 0.7) {
            analysis.recommendations.push('Consider adding data-testid for better stability');
        }
        
        if (analysis.accessibility < 0.8) {
            analysis.recommendations.push('Improve accessibility with proper ARIA labels');
        }
        
        if (analysis.testability < 0.6) {
            analysis.recommendations.push('Add unique identifiers for easier testing');
        }
        
        return analysis;
    }

    classifyElementType(elementInfo) {
        const { tagName, type, role } = elementInfo;
        
        if (tagName === 'button' || role === 'button') return 'button';
        if (tagName === 'a') return 'link';
        if (tagName === 'input') {
            switch (type) {
                case 'text': case 'email': case 'password': return 'textInput';
                case 'checkbox': return 'checkbox';
                case 'radio': return 'radio';
                case 'submit': return 'submitButton';
                default: return 'input';
            }
        }
        if (tagName === 'select') return 'dropdown';
        if (tagName === 'textarea') return 'textArea';
        if (tagName === 'form') return 'form';
        
        return 'generic';
    }

    determineInteractionType(elementInfo) {
        if (elementInfo.isInteractive) {
            if (elementInfo.tagName === 'input' && elementInfo.type === 'text') return 'type';
            if (elementInfo.tagName === 'button') return 'click';
            if (elementInfo.tagName === 'select') return 'select';
            if (elementInfo.tagName === 'a') return 'navigate';
        }
        return 'none';
    }

    assessStability(elementInfo) {
        let score = 0.5; // Base score
        
        if (elementInfo.id) score += 0.3;
        if (elementInfo.dataTestId) score += 0.3;
        if (elementInfo.name) score += 0.2;
        if (elementInfo.ariaLabel) score += 0.2;
        
        // Penalize dynamic classes
        if (elementInfo.className && elementInfo.className.match(/\d+|random|generated/)) {
            score -= 0.2;
        }
        
        return Math.min(1, Math.max(0, score));
    }

    assessAccessibility(elementInfo) {
        let score = 0.5; // Base score
        
        if (elementInfo.ariaLabel) score += 0.2;
        if (elementInfo.role) score += 0.1;
        if (elementInfo.alt && elementInfo.tagName === 'img') score += 0.2;
        
        // Check for form labels
        if (['input', 'select', 'textarea'].includes(elementInfo.tagName)) {
            if (this.hasAssociatedLabel(elementInfo)) score += 0.3;
        }
        
        return Math.min(1, Math.max(0, score));
    }

    assessTestability(elementInfo) {
        let score = 0.3; // Base score
        
        if (elementInfo.id) score += 0.3;
        if (elementInfo.dataTestId) score += 0.4;
        if (elementInfo.name) score += 0.2;
        if (elementInfo.isVisible) score += 0.1;
        if (elementInfo.isInteractive) score += 0.1;
        
        return Math.min(1, Math.max(0, score));
    }

    generateRecommendations(elementInfo, selectors) {
        const recommendations = [];
        
        // Selector recommendations
        if (!elementInfo.id && !elementInfo.dataTestId) {
            recommendations.push({
                type: 'selector',
                priority: 'high',
                message: 'Add a unique ID or data-testid attribute for reliable element selection'
            });
        }
        
        // Accessibility recommendations
        if (elementInfo.isInteractive && !elementInfo.ariaLabel && !this.hasAssociatedLabel(elementInfo)) {
            recommendations.push({
                type: 'accessibility',
                priority: 'medium',
                message: 'Add aria-label or associate with a label for better accessibility'
            });
        }
        
        // Performance recommendations
        if (elementInfo.position.width * elementInfo.position.height > 500000) {
            recommendations.push({
                type: 'performance',
                priority: 'low',
                message: 'Large element detected; consider optimization for better performance'
            });
        }
        
        // Selector strength recommendations
        const bestSelector = this.getBestSelector(selectors);
        if (bestSelector && bestSelector.strength === 'weak') {
            recommendations.push({
                type: 'selector',
                priority: 'medium',
                message: 'Current best selector is weak; consider adding more stable identifiers'
            });
        }
        
        return recommendations;
    }

    getBestSelector(selectors) {
        const selectorArray = Object.values(selectors).flat();
        return selectorArray.sort((a, b) => a.priority - b.priority)[0];
    }

    // Utility Methods
    getElementText(element) {
        if (element.tagName === 'INPUT' || element.tagName === 'TEXTAREA') {
            return element.value || element.placeholder || '';
        }
        
        // Get text content, but limit to direct text to avoid getting too much
        let text = '';
        for (let node of element.childNodes) {
            if (node.nodeType === Node.TEXT_NODE) {
                text += node.textContent;
            }
        }
        
        if (!text.trim()) {
            text = element.textContent || element.innerText || '';
        }
        
        return text.trim().substring(0, 100);
    }

    getAllAttributes(element) {
        const attributes = {};
        for (let attr of element.attributes) {
            attributes[attr.name] = attr.value;
        }
        return attributes;
    }

    isElementVisible(element) {
        const rect = element.getBoundingClientRect();
        const style = window.getComputedStyle(element);
        
        return rect.width > 0 && 
               rect.height > 0 && 
               style.display !== 'none' && 
               style.visibility !== 'hidden' && 
               parseFloat(style.opacity) > 0;
    }

    isElementInteractive(element) {
        const interactiveTags = ['button', 'input', 'select', 'textarea', 'a'];
        const interactiveRoles = ['button', 'link', 'textbox', 'checkbox', 'radio', 'combobox'];
        
        return interactiveTags.includes(element.tagName.toLowerCase()) ||
               interactiveRoles.includes(element.getAttribute('role')) ||
               element.hasAttribute('onclick') ||
               element.hasAttribute('tabindex') ||
               element.contentEditable === 'true';
    }

    hasEventListeners(element) {
        const eventAttributes = [
            'onclick', 'onchange', 'onsubmit', 'onkeydown', 'onkeyup',
            'onmousedown', 'onmouseup', 'onfocus', 'onblur', 'oninput'
        ];
        
        return eventAttributes.some(attr => element.hasAttribute(attr));
    }

    getParentInfo(element) {
        const parent = element.parentElement;
        if (!parent) return null;
        
        return {
            tagName: parent.tagName.toLowerCase(),
            id: parent.id || '',
            className: parent.className || '',
            role: parent.getAttribute('role') || ''
        };
    }

    getSiblingIndex(element) {
        if (!element.parentElement) return 0;
        
        const siblings = Array.from(element.parentElement.children);
        return siblings.indexOf(element);
    }

    generateCSSSelector(element) {
        if (element.id) {
            return `#${element.id}`;
        }
        
        const path = [];
        let current = element;
        
        while (current && current.nodeType === Node.ELEMENT_NODE && current.tagName !== 'BODY') {
            let selector = current.tagName.toLowerCase();
            
            // Add classes if they exist and seem stable
            if (current.className) {
                const classes = current.className.split(/\s+/)
                    .filter(c => c && !c.match(/\d+/) && !c.startsWith('ai-playwright'));
                if (classes.length > 0) {
                    selector += '.' + classes.slice(0, 2).join('.');
                }
            }
            
            // Add nth-child if needed for uniqueness
            if (current.parentElement) {
                const siblings = Array.from(current.parentElement.children)
                    .filter(sibling => sibling.tagName === current.tagName);
                
                if (siblings.length > 1) {
                    const index = siblings.indexOf(current) + 1;
                    selector += `:nth-child(${index})`;
                }
            }
            
            path.unshift(selector);
            current = current.parentElement;
            
            // Stop if we have enough specificity or reached reasonable depth
            if (path.length >= 4) break;
        }
        
        return path.join(' > ');
    }

    generateXPath(element) {
        if (element.id) {
            return `//*[@id="${element.id}"]`;
        }
        
        const path = [];
        let current = element;
        
        while (current && current.nodeType === Node.ELEMENT_NODE && current.tagName !== 'BODY') {
            const tagName = current.tagName.toLowerCase();
            
            if (current.parentElement) {
                const siblings = Array.from(current.parentElement.children)
                    .filter(sibling => sibling.tagName === current.tagName);
                
                let selector = tagName;
                if (siblings.length > 1) {
                    const index = siblings.indexOf(current) + 1;
                    selector += `[${index}]`;
                }
                
                path.unshift(selector);
            } else {
                path.unshift(tagName);
            }
            
            current = current.parentElement;
        }
        
        return '//' + path.join('/');
    }

    evaluateCSSStrength(element) {
        const selector = this.generateCSSSelector(element);
        
        if (selector.includes('#')) return 'strong';
        if (selector.includes('[data-testid]') || selector.includes('[data-test-id]')) return 'strong';
        if (selector.includes('.') && !selector.includes(':nth-child')) return 'medium';
        
        return 'weak';
    }

    getImplicitRole(element) {
        const tagRoles = {
            'button': 'button',
            'a': 'link',
            'input': 'textbox',
            'select': 'combobox',
            'textarea': 'textbox',
            'img': 'img',
            'form': 'form'
        };
        
        const tagName = element.tagName.toLowerCase();
        if (tagName === 'input') {
            const type = element.type;
            if (type === 'checkbox') return 'checkbox';
            if (type === 'radio') return 'radio';
            if (type === 'button' || type === 'submit') return 'button';
        }
        
        return tagRoles[tagName];
    }

    getAssociatedLabel(element) {
        // Check for explicit label association
        if (element.labels && element.labels.length > 0) {
            return element.labels[0].textContent.trim();
        }
        
        // Check for aria-labelledby
        const labelledBy = element.getAttribute('aria-labelledby');
        if (labelledBy) {
            const labelElement = document.getElementById(labelledBy);
            if (labelElement) {
                return labelElement.textContent.trim();
            }
        }
        
        // Check for parent label
        const parentLabel = element.closest('label');
        if (parentLabel) {
            return parentLabel.textContent.trim();
        }
        
        return null;
    }

    hasAssociatedLabel(elementInfo) {
        return !!(elementInfo.ariaLabel || 
                 elementInfo.ariaLabelledBy || 
                 this.getAssociatedLabel({ 
                     labels: [], 
                     getAttribute: (attr) => elementInfo.attributes[attr],
                     closest: () => null 
                 }));
    }

    // Backend Integration Methods
    async saveElementToBackend(elementData) {
        if (!this.isConnected) return false;
        
        try {
            const response = await fetch(`${this.backendUrl}/api/ai/elements`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(elementData)
            });
            
            return response.ok;
        } catch (error) {
            console.error('Failed to save element to backend:', error);
            return false;
        }
    }

    async getElementsFromBackend(url) {
        if (!this.isConnected) return [];
        
        try {
            const response = await fetch(`${this.backendUrl}/api/ai/elements?url=${encodeURIComponent(url)}`);
            if (response.ok) {
                return await response.json();
            }
        } catch (error) {
            console.error('Failed to get elements from backend:', error);
        }
        
        return [];
    }

    async healSelector(originalSelector, pageUrl) {
        if (!this.isConnected) return null;
        
        try {
            const response = await fetch(`${this.backendUrl}/api/healing/heal-selector`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    selector: originalSelector,
                    url: pageUrl,
                    pageElements: Array.from(this.elementCache.values())
                })
            });
            
            if (response.ok) {
                return await response.json();
            }
        } catch (error) {
            console.error('Failed to heal selector:', error);
        }
        
        return null;
    }
}

// Export for use in content script
if (typeof module !== 'undefined' && module.exports) {
    module.exports = AIInspector;
} else {
    window.AIInspector = AIInspector;
}