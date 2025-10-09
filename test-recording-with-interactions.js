import axios from 'axios';
import { chromium } from 'playwright';

async function testRecordingWithInteractions() {
  let browser = null;
  let context = null;
  let page = null;
  
  try {
    console.log('🚀 Starting recording test with actual interactions...');
    
    // Start recording session
    const startResponse = await axios.post('http://localhost:3001/api/codegen/start', {
      useNativeRecording: true,
      url: 'http://localhost:3001/codegen-demo.html'
    });
    
    const sessionId = startResponse.data.data.sessionId;
    console.log(`✅ Recording session started: ${sessionId}`);
    
    // Wait for setup
    await new Promise(resolve => setTimeout(resolve, 3000));
    
    // Launch a separate browser to interact with the page
    console.log('🌐 Launching browser for interactions...');
    browser = await chromium.launch({ headless: false });
    context = await browser.newContext();
    page = await context.newPage();
    
    // Navigate to the demo page
    console.log('📄 Navigating to demo page...');
    await page.goto('http://localhost:3001/codegen-demo.html');
    
    // Wait for page to load
    await page.waitForLoadState('networkidle');
    
    // Perform some interactions
    console.log('🎯 Performing interactions...');
    
    // Try to find and click some elements
    try {
      // Look for buttons or clickable elements
      const buttons = await page.locator('button, input[type="button"], .btn').all();
      if (buttons.length > 0) {
        console.log(`Found ${buttons.length} buttons, clicking the first one...`);
        await buttons[0].click();
        await page.waitForTimeout(1000);
      }
      
      // Look for input fields
      const inputs = await page.locator('input[type="text"], input[type="email"], textarea').all();
      if (inputs.length > 0) {
        console.log(`Found ${inputs.length} input fields, filling the first one...`);
        await inputs[0].fill('Test input from automated script');
        await page.waitForTimeout(1000);
      }
      
      // Try clicking some other elements
      const clickableElements = await page.locator('a, .clickable, [onclick]').all();
      if (clickableElements.length > 0) {
        console.log(`Found ${clickableElements.length} clickable elements, clicking one...`);
        await clickableElements[0].click();
        await page.waitForTimeout(1000);
      }
      
    } catch (interactionError) {
      console.log('⚠️ Some interactions failed:', interactionError.message);
    }
    
    // Wait a bit more
    await page.waitForTimeout(3000);
    
    // Stop recording
    console.log('🛑 Stopping recording session...');
    const stopResponse = await axios.post(`http://localhost:3001/api/codegen/stop/${sessionId}`);
    
    console.log('📋 Recording results:');
    console.log('- Session ID:', stopResponse.data.data.sessionId);
    console.log('- Duration:', stopResponse.data.data.duration, 'ms');
    console.log('- Actions Count:', stopResponse.data.data.actionsCount);
    console.log('- Generated Code Length:', stopResponse.data.data.generatedCode.length);
    
    if (stopResponse.data.data.generatedCode) {
      console.log('📝 Generated Code:');
      console.log(stopResponse.data.data.generatedCode);
    } else {
      console.log('❌ No code was generated');
    }
    
  } catch (error) {
    console.error('❌ Test failed:', error.message);
    if (error.response) {
      console.error('Response data:', error.response.data);
    }
  } finally {
    // Clean up
    if (page) await page.close();
    if (context) await context.close();
    if (browser) await browser.close();
  }
}

testRecordingWithInteractions();