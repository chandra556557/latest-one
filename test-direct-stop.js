import CodegenService from './server/services/CodegenService.js';

async function testDirectStopRecording() {
  console.log('🧪 Testing direct stopRecording method call...\n');

  try {
    const codegenService = new CodegenService();
    
    // 1. Create a mock session directly in the service
    const sessionId = 'test_session_123';
    const mockSession = {
      sessionId,
      status: 'recording',
      startTime: Date.now(),
      useNativeRecording: true,
      nativeRecorderActive: true,
      actions: [],
      pollInterval: null,
      context: null
    };
    
    console.log('1. Creating mock session directly in service...');
    codegenService.recorderSessions.set(sessionId, mockSession);
    console.log(`✅ Mock session created with ID: ${sessionId}`);
    
    // 2. Verify session exists
    console.log('\n2. Verifying session exists...');
    const sessionExists = codegenService.recorderSessions.has(sessionId);
    console.log(`Session exists: ${sessionExists}`);
    
    // 3. Call stopRecording directly
    console.log('\n3. Calling stopRecording method directly...');
    const result = await codegenService.stopRecording(sessionId);
    console.log('✅ stopRecording completed successfully!');
    console.log('Result:', result);
    
    // 4. Verify session cleanup
    console.log('\n4. Verifying session cleanup...');
    const sessionStillExists = codegenService.recorderSessions.has(sessionId);
    console.log(`Session still exists: ${sessionStillExists}`);
    
    if (!sessionStillExists) {
      console.log('✅ Session successfully removed from memory!');
    } else {
      console.log('⚠️ Session still exists in memory');
      const remainingSession = codegenService.recorderSessions.get(sessionId);
      console.log('Remaining session:', remainingSession);
    }
    
    console.log('\n🎉 Direct method test completed!');
    
  } catch (error) {
    console.error('❌ Error during direct method test:', error);
  }
}

testDirectStopRecording();