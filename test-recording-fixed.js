import { chromium } from 'playwright';
import axios from 'axios';

async function testRecordingWithFixedSelector() {
  console.log('🎬 Testing Native Recording with Fixed Selector Generation...');
  
  let browser;
  let sessionId;
  
  try {
    // Start a recording session
    console.log('📝 Starting recording session...');
    const startResponse = await axios.post('http://localhost:3001/api/codegen/start', {
      useNativeRecording: true,
      url: 'http://localhost:3001/codegen-demo.html',
      language: 'javascript'
    });
    
    sessionId = startResponse.data.data.sessionId;
    console.log(`✅ Recording session started: ${sessionId}`);
    
    // Launch a separate browser to interact with the page
    console.log('🌐 Launching browser for interactions...');
    browser = await chromium.launch({ headless: false });
    const context = await browser.newContext();
    const page = await context.newPage();
    
    // Navigate to the demo page
    console.log('🔗 Navigating to demo page...');
    await page.goto('http://localhost:3001/codegen-demo.html');
    await page.waitForLoadState('domcontentloaded');
    
    // Wait a moment for the recording to initialize
    await page.waitForTimeout(2000);
    
    // Perform various interactions
    console.log('🖱️ Performing interactions...');
    
    // Click on different elements
    await page.click('h1'); // Click on the main heading
    await page.waitForTimeout(500);
    
    // Try to find and interact with form elements
    const usernameInput = page.locator('[data-testid="username-input"]');
    if (await usernameInput.count() > 0) {
      await usernameInput.fill('testuser123');
      await page.waitForTimeout(500);
    }
    
    const emailInput = page.locator('[data-testid="email-input"]');
    if (await emailInput.count() > 0) {
      await emailInput.fill('test@example.com');
      await page.waitForTimeout(500);
    }
    
    // Click on buttons
    const loginButton = page.locator('[data-testid="login-button"]');
    if (await loginButton.count() > 0) {
      await loginButton.click();
      await page.waitForTimeout(500);
    }
    
    // Try clicking on other interactive elements
    const checkboxes = page.locator('input[type="checkbox"]');
    const checkboxCount = await checkboxes.count();
    if (checkboxCount > 0) {
      await checkboxes.first().check();
      await page.waitForTimeout(500);
    }
    
    // Try selecting radio buttons
    const radioButtons = page.locator('input[type="radio"]');
    const radioCount = await radioButtons.count();
    if (radioCount > 0) {
      await radioButtons.first().click();
      await page.waitForTimeout(500);
    }
    
    console.log('⏳ Waiting for actions to be recorded...');
    await page.waitForTimeout(3000);
    
    // Stop the recording session
    console.log('⏹️ Stopping recording session...');
    const stopResponse = await axios.post(`http://localhost:3001/api/codegen/stop/${sessionId}`);
    
    console.log('📊 Recording Results:');
    console.log(`Actions Count: ${stopResponse.data.data.actionsCount}`);
    console.log(`Generated Code Length: ${stopResponse.data.data.generatedCode.length}`);
    
    if (stopResponse.data.data.actionsCount > 0) {
      console.log('✅ SUCCESS: Actions were recorded!');
      console.log('📝 Generated Code Preview:');
      console.log(stopResponse.data.data.generatedCode.substring(0, 500) + '...');
    } else {
      console.log('❌ FAILURE: No actions were recorded');
    }
    
    return stopResponse.data.data;
    
  } catch (error) {
    console.error('❌ Test failed:', error.message);
    return null;
  } finally {
    if (browser) {
      await browser.close();
    }
  }
}

// Run the test
testRecordingWithFixedSelector()
  .then(result => {
    if (result && result.actionsCount > 0) {
      console.log('🎉 Test completed successfully!');
      process.exit(0);
    } else {
      console.log('💥 Test failed - no actions recorded');
      process.exit(1);
    }
  })
  .catch(error => {
    console.error('💥 Test error:', error);
    process.exit(1);
  });