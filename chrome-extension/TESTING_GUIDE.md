# 🧪 Chrome Extension Local Testing Guide

## 📋 Prerequisites

Before testing the Chrome extension locally, ensure you have:

1. **Backend Server Running** - The extension requires the backend API
2. **Chrome Browser** - Latest version recommended
3. **Extension Files** - All extension files in the `chrome-extension` directory

## 🚀 Step-by-Step Testing Instructions

### 1. Start the Backend Server

First, ensure your backend server is running:

```bash
# Navigate to project directory
cd project

# Start the development server
npm run dev:server
```

The server should be running on `http://localhost:3001`

### 2. Load Extension in Chrome

#### Method 1: Developer Mode (Recommended)

1. **Open Chrome** and navigate to `chrome://extensions/`
2. **Enable Developer Mode** - Toggle the switch in the top-right corner
3. **Click "Load unpacked"** button
4. **Select the extension directory**: 
   ```
   c:\Users\Chandra.Nannapaneni\Downloads\project-bolt-sb1-bfnvplby\project\chrome-extension
   ```
5. **Verify Installation** - The extension should appear in your extensions list

#### Method 2: Drag and Drop

1. Open `chrome://extensions/` with Developer Mode enabled
2. Drag the entire `chrome-extension` folder into the Chrome extensions page
3. Chrome will automatically load the extension

### 3. Pin the Extension

1. **Click the Extensions icon** (puzzle piece) in Chrome toolbar
2. **Find "AI Playwright Extension"** in the dropdown
3. **Click the pin icon** to pin it to the toolbar for easy access

### 4. Test Extension Features

#### 🔍 Element Inspection Mode
1. **Open any webpage** (try the demo page: `http://localhost:3001/codegen-demo.html`)
2. **Click the extension icon** in the toolbar
3. **Click "🔍 Start Inspection"** button
4. **Hover over elements** - They should highlight with blue borders
5. **Click elements** - AI analysis should appear in the popup
6. **Press Escape** to exit inspection mode

#### 🎯 Test Recording
1. **Click "🔴 Start Recording"** in the extension popup
2. **Interact with the webpage** (click buttons, fill forms, etc.)
3. **Click "⏹️ Stop Recording"** when done
4. **Click "🧪 Generate Test"** to create Playwright test code
5. **View generated code** in the popup

#### 🎬 Playwright Codegen
1. **Navigate to "🎬 Playwright Codegen"** section in popup
2. **Select your preferred language** (JavaScript, TypeScript, etc.)
3. **Configure recording options** (checkboxes)
4. **Click "🎬 Start Native Recording"**
5. **Interact with the webpage**
6. **Click "⏹️ Stop Recording"**
7. **Click "📋 Get Generated Code"** to view the test
8. **Use Copy/Download buttons** to save the code

#### 🤖 AI Features
1. **Test AI Element Analysis** - Inspect elements and check AI suggestions
2. **Test Smart Selectors** - Verify robust selector generation
3. **Test Healing Mode** - Enable healing and test selector resilience

## 🛠️ Debugging and Troubleshooting

### Chrome DevTools for Extensions

1. **Right-click the extension icon** → "Inspect popup"
2. **Open DevTools** to see console logs and errors
3. **Check Network tab** for API calls to backend
4. **Monitor Console** for JavaScript errors

### Common Issues and Solutions

#### ❌ Extension Not Loading
- **Check manifest.json** - Ensure valid JSON syntax
- **Verify file permissions** - All files should be readable
- **Check Chrome version** - Ensure compatibility

#### ❌ Backend Connection Failed
- **Verify server is running** on `http://localhost:3001`
- **Check CORS settings** in backend configuration
- **Test API endpoints** manually with curl or Postman

#### ❌ Recording Not Working
- **Check content script injection** - Verify in DevTools
- **Test on different websites** - Some sites block content scripts
- **Check console errors** - Look for JavaScript errors

#### ❌ Codegen Features Not Working
- **Verify backend codegen service** is running
- **Check API endpoints** are responding
- **Test with simple interactions** first

### Testing Commands

```bash
# Test backend health
curl http://localhost:3001/api/health

# Test codegen endpoint
curl -X POST http://localhost:3001/api/codegen/start-recording \
  -H "Content-Type: application/json" \
  -d '{"language": "javascript", "url": "http://example.com"}'

# Check server logs
npm run dev:server
```

## 📊 Testing Checklist

### ✅ Basic Functionality
- [ ] Extension loads without errors
- [ ] Popup opens and displays correctly
- [ ] Backend connection status shows "Connected"
- [ ] All buttons are clickable and responsive

### ✅ Element Inspection
- [ ] Inspection mode activates with keyboard shortcut (Ctrl+Shift+I)
- [ ] Elements highlight on hover
- [ ] Element details appear in popup
- [ ] AI analysis provides useful suggestions
- [ ] Escape key exits inspection mode

### ✅ Test Recording
- [ ] Recording starts and stops correctly
- [ ] User interactions are captured
- [ ] Recording indicator shows active state
- [ ] Generated test code is valid Playwright syntax
- [ ] Actions are properly sequenced

### ✅ Playwright Codegen
- [ ] Native recording starts successfully
- [ ] Language selection works
- [ ] Recording options are applied
- [ ] Generated code is retrieved
- [ ] Code can be copied and downloaded
- [ ] Language conversion works

### ✅ AI Features
- [ ] Smart selector generation
- [ ] Element analysis and suggestions
- [ ] Healing mode selector improvements
- [ ] Context-aware recommendations

### ✅ Error Handling
- [ ] Graceful handling of backend disconnection
- [ ] User-friendly error messages
- [ ] Recovery from failed operations
- [ ] Proper cleanup on extension disable

## 🔧 Development Testing

### Hot Reload Testing
1. **Make changes** to extension files
2. **Go to chrome://extensions/**
3. **Click the refresh icon** on your extension
4. **Test the changes** immediately

### Console Debugging
```javascript
// Add debug logs in your extension code
console.log('Extension loaded');
console.log('Backend response:', response);
console.error('Error occurred:', error);
```

### Network Monitoring
1. **Open DevTools** → Network tab
2. **Filter by XHR/Fetch** to see API calls
3. **Monitor request/response** data
4. **Check for failed requests**

## 📱 Testing on Different Pages

### Recommended Test Pages
1. **Demo Page**: `http://localhost:3001/codegen-demo.html`
2. **Simple HTML**: `http://localhost:3001/test-page.html`
3. **External Sites**: `https://example.com`
4. **Complex SPAs**: React/Vue applications
5. **E-commerce Sites**: Amazon, eBay (for real-world testing)

### Cross-Site Testing
- Test on different domains
- Verify CORS handling
- Check content security policies
- Test iframe interactions

## 🚀 Performance Testing

### Memory Usage
1. **Open Chrome Task Manager** (Shift+Esc)
2. **Monitor extension memory usage**
3. **Check for memory leaks** during extended use
4. **Test with multiple tabs open**

### Response Times
- Measure API response times
- Test with slow network conditions
- Monitor UI responsiveness
- Check for blocking operations

## 📋 Final Validation

Before considering the extension ready for production:

1. **All features work as expected**
2. **No console errors or warnings**
3. **Backend integration is stable**
4. **Performance is acceptable**
5. **Error handling is robust**
6. **User experience is smooth**

## 🎯 Next Steps

After local testing is complete:
1. **Package for distribution** (if needed)
2. **Submit to Chrome Web Store** (optional)
3. **Deploy backend to production**
4. **Update extension configuration** for production URLs
5. **Monitor usage and performance**

---

## 📞 Support

If you encounter issues during testing:
1. Check the console for error messages
2. Verify backend server is running
3. Test with a fresh Chrome profile
4. Review the troubleshooting section above
5. Check network connectivity and firewall settings