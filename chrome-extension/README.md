# AI Playwright Testing Suite - Chrome Extension

A powerful Chrome extension that integrates browser-based Playwright features with your existing AI Element Inspector project. This extension enables real-time element inspection, test recording, and AI-powered selector optimization directly in the browser.

## Features

🎭 **Browser-Based Playwright Integration**
- Real-time element inspection and analysis
- Interactive test recording and playback
- AI-powered selector generation and optimization
- Self-healing selector capabilities

🤖 **AI-Powered Analysis**
- Intelligent element classification
- Selector strength assessment
- Accessibility evaluation
- Performance recommendations

🔧 **Developer Tools**
- Visual element highlighting
- Comprehensive element information tooltips
- Real-time action recording
- Backend synchronization

## Prerequisites

- Chrome browser (version 88 or higher)
- Backend server running on `http://localhost:3001`
- Node.js project with AI Element Inspector

## Installation

### 1. Load Extension in Chrome

1. Open Chrome and navigate to `chrome://extensions/`
2. Enable "Developer mode" in the top right corner
3. Click "Load unpacked" button
4. Select the `chrome-extension` folder from your project directory
5. The extension should now appear in your extensions list

### 2. Verify Backend Connection

1. Ensure your backend server is running:
   ```bash
   npm run dev:server
   ```

2. Check that the server is accessible at `http://localhost:3001/api/health`

3. The extension popup should show "Connected" status when the backend is available

## Usage

### Opening the Extension

1. Click the AI Playwright extension icon in the Chrome toolbar
2. Or use the keyboard shortcut `Ctrl+Shift+P` (customizable in Chrome settings)

### Element Inspection Mode

1. **Start Inspection**: Click "Start Inspection Mode" in the popup
2. **Inspect Elements**: Hover over page elements to see detailed information
3. **View Analysis**: Click on elements to get AI-powered analysis
4. **Stop Inspection**: Click "Stop Inspection" or press `Escape`

**Keyboard Shortcuts:**
- `Ctrl+Shift+I`: Toggle inspection mode
- `Escape`: Exit inspection mode

### Test Recording

1. **Start Recording**: Click "Start Recording" in the popup
2. **Interact with Page**: Perform actions you want to record (clicks, typing, etc.)
3. **Stop Recording**: Click "Stop Recording" when finished
4. **Generate Test**: Click "Generate Test Code" to create Playwright test code

**Keyboard Shortcuts:**
- `Ctrl+Shift+R`: Toggle recording mode

### AI Features

#### Element Discovery
- Click "Discover Page Elements" to automatically find all interactive elements
- Results are synchronized with the backend for analysis

#### Selector Optimization
- Click "AI Element Analysis" to analyze current page elements
- Use "Heal Broken Selectors" to fix outdated selectors
- "Optimize Selectors" improves selector reliability

#### Backend Integration
- "Sync with Backend" uploads discovered elements to the server
- "Open Dashboard" launches the web-based dashboard

## Extension Components

### Core Files

- **`manifest.json`**: Extension configuration and permissions
- **`background.js`**: Service worker for backend communication
- **`content-script.js`**: Main content script for page interaction
- **`content-script.css`**: Styling for inspection overlays
- **`popup.html/js`**: Extension popup interface
- **`injected-script.js`**: Page context script for DOM access
- **`ai-inspector.js`**: AI analysis and selector generation

### Key Features

#### Visual Feedback
- **Element Highlighting**: Interactive elements are highlighted during inspection
- **Tooltips**: Detailed element information displayed on hover
- **Recording Indicator**: Visual feedback when recording is active
- **Action Feedback**: Confirmation of recorded actions

#### Selector Strategies
The extension generates multiple selector types:
- **ID Selectors**: `#elementId` (highest priority)
- **Data Test IDs**: `[data-testid="value"]`
- **ARIA Labels**: `[aria-label="value"]`
- **Text-based**: `button:has-text("Click Me")`
- **CSS Selectors**: `.class-name > element`
- **XPath**: `//div[@class="example"]`
- **Playwright Selectors**: `role=button[name="Submit"]`

#### AI Analysis
- **Element Classification**: Automatically categorizes elements
- **Stability Assessment**: Evaluates selector reliability
- **Accessibility Scoring**: Checks ARIA compliance
- **Performance Impact**: Analyzes rendering cost

## Configuration

### Backend URL
The extension connects to `http://localhost:3001` by default. To change this:

1. Open `background.js`
2. Modify the `backendUrl` variable
3. Reload the extension

### Permissions
The extension requires these permissions:
- `activeTab`: Access current tab content
- `storage`: Save extension state
- `scripting`: Inject scripts into pages
- `tabs`: Manage browser tabs
- `webNavigation`: Monitor page navigation

## Troubleshooting

### Extension Not Loading
1. Check that Developer mode is enabled
2. Verify all files are in the chrome-extension folder
3. Look for errors in `chrome://extensions/`

### Backend Connection Issues
1. Ensure backend server is running on port 3001
2. Check for CORS issues in browser console
3. Verify firewall settings allow localhost connections

### Element Inspection Not Working
1. Refresh the page after loading the extension
2. Check browser console for JavaScript errors
3. Ensure content scripts are properly injected

### Recording Issues
1. Make sure recording is started before interacting
2. Check that events are being captured in the console
3. Verify popup shows correct action count

## Development

### File Structure
```
chrome-extension/
├── manifest.json          # Extension manifest
├── background.js          # Service worker
├── content-script.js      # Content script
├── content-script.css     # Content styles
├── popup.html            # Popup interface
├── popup.js              # Popup logic
├── injected-script.js    # Page context script
├── ai-inspector.js       # AI analysis module
└── README.md             # This file
```

### Testing
1. Load the extension in Chrome
2. Navigate to a test page
3. Open browser DevTools to monitor console output
4. Test each feature systematically

### Debugging
- Use `chrome://extensions/` to view extension errors
- Check browser console for content script issues
- Monitor network tab for backend communication
- Use `chrome://inspect/#service-workers` for background script debugging

## Red Hat 8 Deployment

For deployment on Red Hat 8 servers with standard Chrome installation:

### 1. Install Chrome on Red Hat 8
```bash
# Add Google Chrome repository
sudo dnf config-manager --add-repo https://dl.google.com/linux/chrome/rpm/stable/x86_64/google-chrome.repo

# Install Chrome
sudo dnf install google-chrome-stable

# Verify installation
google-chrome --version
```

### 2. Deploy Extension
```bash
# Copy extension files to server
scp -r chrome-extension/ user@redhat-server:/path/to/project/

# Set proper permissions
chmod -R 755 /path/to/project/chrome-extension/
```

### 3. Load Extension on Server
1. Start Chrome on the server: `google-chrome`
2. Navigate to `chrome://extensions/`
3. Enable Developer mode
4. Load the extension from the deployed directory

### 4. Configure Backend Access
Ensure the backend server is accessible:
```bash
# Start backend server
cd /path/to/project
npm run dev:server

# Verify server is running
curl http://localhost:3001/api/health
```

## API Integration

The extension integrates with these backend endpoints:

- `GET /api/health` - Health check
- `POST /api/ai/elements` - Save element data
- `GET /api/ai/elements` - Retrieve elements
- `POST /api/ai/analyze-element` - AI element analysis
- `POST /api/healing/heal-selector` - Selector healing
- `POST /api/codegen/generate` - Test code generation
- `GET /api/discover-elements` - Element discovery

## Security Considerations

- Extension only runs on pages you explicitly activate it on
- No sensitive data is stored locally
- All backend communication uses standard HTTP/HTTPS
- Content scripts are isolated from page JavaScript context

## Support

For issues and questions:
1. Check the browser console for error messages
2. Verify backend server connectivity
3. Review extension permissions in Chrome settings
4. Check the project's main documentation for backend setup

## Version History

- **v1.0.0**: Initial release with core inspection and recording features
- Integration with existing AI Element Inspector
- Support for Red Hat 8 deployment