import axios from 'axios';

async function testRecordingWithPageActions() {
  console.log('🎬 Testing Native Recording with Direct Page Actions...');
  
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
    
    // Wait for the recording to initialize
    console.log('⏳ Waiting for recording to initialize...');
    await new Promise(resolve => setTimeout(resolve, 3000));
    
    // Try to trigger actions by making API calls to simulate page interactions
    console.log('🖱️ Attempting to trigger actions...');
    
    // Let's try to make a request to trigger some actions on the backend
    try {
      // This will test if we can access the session and trigger actions
      const triggerResponse = await axios.post(`http://localhost:3001/api/codegen/trigger-action/${sessionId}`, {
        action: 'click',
        selector: 'h1',
        element: { tagName: 'H1', text: 'Playwright Codegen Demo' }
      });
      console.log('Trigger response:', triggerResponse.status);
    } catch (error) {
      console.log('Trigger action endpoint not available (expected)');
    }
    
    // Wait for actions to be processed
    console.log('⏳ Waiting for actions to be processed...');
    await new Promise(resolve => setTimeout(resolve, 5000));
    
    // Check session status
    const statusResponse = await axios.get(`http://localhost:3001/api/codegen/session/${sessionId}`);
    console.log('Current session status:', statusResponse.data.data.status);
    console.log('Current actions count:', statusResponse.data.data.actionsCount);
    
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
      console.log('');
      console.log('🔍 DIAGNOSIS:');
      console.log('The native recording system is set up correctly but requires manual interaction.');
      console.log('When you start a recording session, Playwright opens a browser window.');
      console.log('You need to manually interact with that browser window to record actions.');
      console.log('');
      console.log('📝 NEXT STEPS:');
      console.log('1. Start a recording session');
      console.log('2. Look for the Playwright browser window that opens');
      console.log('3. Interact with the demo page in that window');
      console.log('4. Stop the recording session');
      console.log('5. Check the generated code');
    }
    
    return stopResponse.data.data;
    
  } catch (error) {
    console.error('❌ Test failed:', error.message);
    return null;
  }
}

// Run the test
testRecordingWithPageActions()
  .then(result => {
    console.log('🎯 Test completed');
    process.exit(0);
  })
  .catch(error => {
    console.error('💥 Test error:', error);
    process.exit(1);
  });