import axios from 'axios';

/**
 * Demo: Native Recording System
 * 
 * This script demonstrates how to use the native recording system.
 * The native recording system captures real user interactions in a browser
 * and generates Playwright test code automatically.
 */

class NativeRecordingDemo {
  constructor() {
    this.baseUrl = 'http://localhost:3001';
    this.sessionId = null;
  }

  async startRecording(options = {}) {
    const {
      url = 'http://localhost:3001/codegen-demo.html',
      language = 'javascript',
      viewport = { width: 1280, height: 720 }
    } = options;

    console.log('🎬 Starting Native Recording Session...');
    console.log(`📄 Target URL: ${url}`);
    console.log(`💻 Language: ${language}`);
    
    try {
      const response = await axios.post(`${this.baseUrl}/api/codegen/start`, {
        useNativeRecording: true,
        url,
        language,
        viewport
      });

      this.sessionId = response.data.data.sessionId;
      
      console.log(`✅ Recording session started successfully!`);
      console.log(`🆔 Session ID: ${this.sessionId}`);
      console.log(`🔗 Preview URL: ${response.data.data.previewUrl}`);
      console.log('');
      console.log('🚨 IMPORTANT INSTRUCTIONS:');
      console.log('1. A browser window should have opened automatically');
      console.log('2. Navigate to that browser window');
      console.log('3. Interact with the demo page (click buttons, fill forms, etc.)');
      console.log('4. Your actions will be recorded automatically');
      console.log('5. When done, run stopRecording() or press Ctrl+C');
      console.log('');
      
      return {
        sessionId: this.sessionId,
        previewUrl: response.data.data.previewUrl,
        status: 'recording'
      };
      
    } catch (error) {
      console.error('❌ Failed to start recording:', error.message);
      throw error;
    }
  }

  async getSessionStatus() {
    if (!this.sessionId) {
      throw new Error('No active recording session');
    }

    try {
      const response = await axios.get(`${this.baseUrl}/api/codegen/session/${this.sessionId}`);
      const data = response.data.data;
      
      console.log('📊 Session Status:');
      console.log(`🆔 Session ID: ${this.sessionId}`);
      console.log(`📈 Status: ${data.status}`);
      console.log(`🎯 Actions Count: ${data.actionsCount}`);
      console.log(`⏱️ Duration: ${Math.round((Date.now() - new Date(data.startTime)) / 1000)}s`);
      
      return data;
      
    } catch (error) {
      console.error('❌ Failed to get session status:', error.message);
      throw error;
    }
  }

  async stopRecording() {
    if (!this.sessionId) {
      throw new Error('No active recording session');
    }

    console.log('⏹️ Stopping recording session...');
    
    try {
      const response = await axios.post(`${this.baseUrl}/api/codegen/stop/${this.sessionId}`);
      const data = response.data.data;
      
      console.log('');
      console.log('🎉 Recording completed successfully!');
      console.log('📊 Final Results:');
      console.log(`🎯 Actions Recorded: ${data.actionsCount}`);
      console.log(`📝 Generated Code Length: ${data.generatedCode.length} characters`);
      console.log('');
      
      if (data.actionsCount > 0) {
        console.log('✅ SUCCESS: Actions were recorded!');
        console.log('📝 Generated Playwright Code:');
        console.log('─'.repeat(50));
        console.log(data.generatedCode);
        console.log('─'.repeat(50));
        
        // Save the generated code to a file
        const fs = await import('fs');
        const filename = `generated-test-${this.sessionId}.js`;
        fs.writeFileSync(filename, data.generatedCode);
        console.log(`💾 Code saved to: ${filename}`);
        
      } else {
        console.log('⚠️ No actions were recorded.');
        console.log('💡 Make sure you interacted with the browser window that Playwright opened.');
      }
      
      this.sessionId = null;
      return data;
      
    } catch (error) {
      console.error('❌ Failed to stop recording:', error.message);
      throw error;
    }
  }

  async runInteractiveDemo() {
    console.log('🎭 Interactive Native Recording Demo');
    console.log('═'.repeat(50));
    
    try {
      // Start recording
      await this.startRecording();
      
      // Monitor session status
      const statusInterval = setInterval(async () => {
        try {
          await this.getSessionStatus();
        } catch (error) {
          // Session might have ended
          clearInterval(statusInterval);
        }
      }, 5000);
      
      // Wait for user to interact and then stop
      console.log('⏳ Recording in progress... Press Ctrl+C when done or wait 60 seconds');
      
      // Auto-stop after 60 seconds
      setTimeout(async () => {
        clearInterval(statusInterval);
        try {
          await this.stopRecording();
          process.exit(0);
        } catch (error) {
          console.error('Error during auto-stop:', error.message);
          process.exit(1);
        }
      }, 60000);
      
      // Handle Ctrl+C
      process.on('SIGINT', async () => {
        console.log('\n🛑 Stopping recording...');
        clearInterval(statusInterval);
        try {
          await this.stopRecording();
          process.exit(0);
        } catch (error) {
          console.error('Error during manual stop:', error.message);
          process.exit(1);
        }
      });
      
    } catch (error) {
      console.error('💥 Demo failed:', error.message);
      process.exit(1);
    }
  }
}

// Export for use as a module
export default NativeRecordingDemo;

// Run demo if this file is executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  const demo = new NativeRecordingDemo();
  demo.runInteractiveDemo();
}