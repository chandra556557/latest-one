import fetch from 'node-fetch';

const BASE_URL = 'http://localhost:3001/api';

async function testStopRecording() {
  console.log('🧪 Testing stop recording functionality...\n');

  try {
    // 1. Start a recording session
    console.log('1. Starting a recording session...');
    const startResponse = await fetch(`${BASE_URL}/codegen/start`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        url: 'https://example.com',
        useNativeRecording: true
      })
    });

    if (!startResponse.ok) {
      throw new Error(`Failed to start recording: ${startResponse.status}`);
    }

    const startData = await startResponse.json();
    const sessionId = startData.data.sessionId;
    console.log(`✅ Recording started with session ID: ${sessionId}\n`);

    // 2. Wait a moment to let the recording initialize
    console.log('2. Waiting for recording to initialize...');
    await new Promise(resolve => setTimeout(resolve, 3000));

    // 3. Check session status before stopping
    console.log('3. Checking session status before stopping...');
    const statusResponse = await fetch(`${BASE_URL}/codegen/session/${sessionId}`);
    const statusData = await statusResponse.json();
    console.log(`Session status: ${statusData.data.status}`);
    console.log(`Actions recorded: ${statusData.data.actionsCount || 0}\n`);

    // 4. Stop the recording
    console.log('4. Stopping the recording...');
    const stopResponse = await fetch(`${BASE_URL}/codegen/stop/${sessionId}`, {
      method: 'POST'
    });

    if (!stopResponse.ok) {
      throw new Error(`Failed to stop recording: ${stopResponse.status}`);
    }

    const stopData = await stopResponse.json();
    console.log('✅ Recording stopped successfully!');
    console.log(`Duration: ${stopData.data.duration}ms`);
    console.log(`Actions recorded: ${stopData.data.actionsCount}`);
    console.log(`Recording method: ${stopData.data.recordingMethod}\n`);

    // 5. Verify session is removed from memory
    console.log('5. Verifying session cleanup...');
    await new Promise(resolve => setTimeout(resolve, 1000));
    
    const cleanupCheckResponse = await fetch(`${BASE_URL}/codegen/session/${sessionId}`);
    const cleanupData = await cleanupCheckResponse.json();
    
    if (cleanupData.status === 'error' && cleanupData.message === 'Recording session not found') {
      console.log('✅ Session successfully removed from memory!');
    } else {
      console.log('⚠️ Session still exists in memory - this might cause background processes to continue');
      console.log(`Session status: ${cleanupData.data?.status}`);
    }

    console.log('\n🎉 Stop recording test completed successfully!');

  } catch (error) {
    console.error('❌ Test failed:', error.message);
    process.exit(1);
  }
}

testStopRecording();