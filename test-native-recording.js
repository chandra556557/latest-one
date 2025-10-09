import axios from 'axios';

async function testNativeRecording() {
  try {
    console.log('🚀 Starting native recording test...');
    
    // Start recording session
    const startResponse = await axios.post('http://localhost:3001/api/codegen/start', {
      useNativeRecording: true,
      url: 'http://localhost:3001/codegen-demo.html'
    });
    
    const sessionId = startResponse.data.data.sessionId;
    console.log(`✅ Recording session started: ${sessionId}`);
    
    // Wait a moment for setup
    await new Promise(resolve => setTimeout(resolve, 2000));
    
    // Simulate some actions by calling the API to interact with the page
    console.log('🎯 Simulating user interactions...');
    
    // Get the session to access the page directly
    const sessionResponse = await axios.get(`http://localhost:3001/api/codegen/session/${sessionId}`);
    console.log('📊 Session status:', sessionResponse.data.data.status);
    
    // Wait for some time to allow manual interactions
    console.log('⏳ Waiting 10 seconds for potential interactions...');
    await new Promise(resolve => setTimeout(resolve, 10000));
    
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
  }
}

testNativeRecording();