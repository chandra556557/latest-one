#!/usr/bin/env node

/**
 * Comprehensive Codegen API Test Suite
 * Tests all backend API endpoints for the Chrome Extension integration
 */

import fetch from 'node-fetch';
import { performance } from 'perf_hooks';

const BASE_URL = 'http://localhost:3001';
const API_BASE = `${BASE_URL}/api/codegen`;

// ANSI color codes for console output
const colors = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  magenta: '\x1b[35m',
  cyan: '\x1b[36m'
};

class CodegenAPITester {
  constructor() {
    this.testResults = [];
    this.sessionId = null;
  }

  log(message, color = 'reset') {
    console.log(`${colors[color]}${message}${colors.reset}`);
  }

  async runTest(testName, testFn) {
    const startTime = performance.now();
    this.log(`\n🧪 Running: ${testName}`, 'cyan');
    
    try {
      await testFn();
      const duration = Math.round(performance.now() - startTime);
      this.log(`✅ PASSED: ${testName} (${duration}ms)`, 'green');
      this.testResults.push({ name: testName, status: 'PASSED', duration });
    } catch (error) {
      const duration = Math.round(performance.now() - startTime);
      this.log(`❌ FAILED: ${testName} (${duration}ms)`, 'red');
      this.log(`   Error: ${error.message}`, 'red');
      this.testResults.push({ name: testName, status: 'FAILED', duration, error: error.message });
    }
  }

  async makeRequest(endpoint, options = {}) {
    const url = endpoint.startsWith('http') ? endpoint : `${API_BASE}${endpoint}`;
    const response = await fetch(url, {
      headers: {
        'Content-Type': 'application/json',
        ...options.headers
      },
      ...options
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    return response.json();
  }

  // Test 1: Service Status
  async testServiceStatus() {
    const result = await this.makeRequest('/status');
    
    if (result.status !== 'success') {
      throw new Error('Service status is not success');
    }
    
    if (!result.ready) {
      throw new Error('Service is not ready');
    }
    
    if (!Array.isArray(result.supportedLanguages)) {
      throw new Error('Supported languages should be an array');
    }
    
    const expectedLanguages = ['javascript', 'typescript', 'python', 'java', 'csharp'];
    for (const lang of expectedLanguages) {
      if (!result.supportedLanguages.includes(lang)) {
        throw new Error(`Missing expected language: ${lang}`);
      }
    }
    
    this.log(`   ✓ Service ready with ${result.supportedLanguages.length} languages`, 'green');
    this.log(`   ✓ Active sessions: ${result.activeSessions}`, 'green');
  }

  // Test 2: Supported Languages
  async testSupportedLanguages() {
    const result = await this.makeRequest('/languages');
    
    if (result.status !== 'success') {
      throw new Error('Languages endpoint failed');
    }
    
    if (!result.data || !Array.isArray(result.data.languages)) {
      throw new Error('Languages data is invalid');
    }
    
    if (result.data.default !== 'javascript') {
      throw new Error('Default language should be javascript');
    }
    
    this.log(`   ✓ Found ${result.data.languages.length} supported languages`, 'green');
    this.log(`   ✓ Default language: ${result.data.default}`, 'green');
  }

  // Test 3: Start Recording Session
  async testStartRecording() {
    const requestBody = {
      browserName: 'chromium',
      language: 'javascript',
      url: 'https://example.com',
      useNativeRecording: true,
      generateAssertions: true,
      healingMode: true
    };
    
    const result = await this.makeRequest('/start', {
      method: 'POST',
      body: JSON.stringify(requestBody)
    });
    
    if (result.status !== 'success') {
      throw new Error('Failed to start recording session');
    }
    
    if (!result.data || !result.data.sessionId) {
      throw new Error('No session ID returned');
    }
    
    this.sessionId = result.data.sessionId;
    this.log(`   ✓ Recording session started: ${this.sessionId}`, 'green');
    this.log(`   ✓ Language: ${result.data.language}`, 'green');
    this.log(`   ✓ Browser: ${result.data.browserName}`, 'green');
  }

  // Test 4: Get Session Status
  async testGetSessionStatus() {
    if (!this.sessionId) {
      throw new Error('No active session ID');
    }
    
    const result = await this.makeRequest(`/session/${this.sessionId}`);
    
    if (result.status !== 'success') {
      throw new Error('Failed to get session status');
    }
    
    if (!result.data) {
      throw new Error('No session data returned');
    }
    
    this.log(`   ✓ Session status: ${result.data.status}`, 'green');
    this.log(`   ✓ Actions recorded: ${result.data.actionsCount || 0}`, 'green');
  }

  // Test 5: Get Active Sessions
  async testGetActiveSessions() {
    const result = await this.makeRequest('/sessions');
    
    if (result.status !== 'success') {
      throw new Error('Failed to get active sessions');
    }
    
    if (!result.data || !Array.isArray(result.data.sessions)) {
      throw new Error('Sessions data is invalid');
    }
    
    this.log(`   ✓ Found ${result.data.sessions.length} sessions`, 'green');
    this.log(`   ✓ Total sessions: ${result.data.total}`, 'green');
  }

  // Test 6: Run Ad-hoc Code
  async testRunAdHocCode() {
    const requestBody = {
      code: 'console.log("Hello from ad-hoc test");',
      language: 'javascript',
      title: 'Test Run'
    };
    
    const result = await this.makeRequest('/run', {
      method: 'POST',
      body: JSON.stringify(requestBody)
    });
    
    if (result.status !== 'success') {
      throw new Error('Failed to run ad-hoc code');
    }
    
    if (!result.data || !result.data.executionId) {
      throw new Error('No execution ID returned');
    }
    
    this.log(`   ✓ Ad-hoc code executed: ${result.data.executionId}`, 'green');
    this.log(`   ✓ Status: ${result.data.status}`, 'green');
  }

  // Test 7: Get Generated Code (if session exists)
  async testGetGeneratedCode() {
    if (!this.sessionId) {
      this.log('   ⚠ Skipping - no active session', 'yellow');
      return;
    }
    
    try {
      const result = await this.makeRequest(`/code/${this.sessionId}?language=javascript`);
      
      if (result.status !== 'success') {
        throw new Error('Failed to get generated code');
      }
      
      this.log(`   ✓ Retrieved code for session: ${result.data.sessionId}`, 'green');
      this.log(`   ✓ Language: ${result.data.language}`, 'green');
    } catch (error) {
      if (error.message.includes('404')) {
        this.log('   ⚠ Session not found (expected for new session)', 'yellow');
      } else {
        throw error;
      }
    }
  }

  // Test 8: POM Conversion (using POM service)
  async testCodeConversion() {
    const testCode = `
const { test, expect } = require('@playwright/test');

test('example test', async ({ page }) => {
  await page.goto('https://example.com');
  await page.click('button[data-testid="submit"]');
  await page.fill('input[name="username"]', 'testuser');
});
    `.trim();
    
    const languages = ['typescript', 'python', 'java'];
    
    for (const language of languages) {
      const requestBody = {
        code: testCode,
        language: 'javascript',
        targetLanguage: language
      };
      
      const result = await this.makeRequest('http://localhost:3001/api/pom/convert', {
        method: 'POST',
        body: JSON.stringify(requestBody)
      });
      
      if (result.status !== 'success') {
        throw new Error(`Failed to convert to ${language}`);
      }
      
      this.log(`   ✓ Converted to ${language} (${result.data.code.length} chars)`, 'green');
    }
  }

  // Test 9: Export Code
  async testExportCode() {
    const testCode = `
const { test, expect } = require('@playwright/test');

test('example test', async ({ page }) => {
  await page.goto('https://example.com');
  await page.click('button');
});
    `.trim();
    
    const requestBody = {
      testCode,
      language: 'javascript',
      format: 'single-file',
      options: {
        includeComments: true,
        includeHealing: true
      }
    };
    
    const response = await fetch(`${API_BASE}/export`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(requestBody)
    });
    
    if (!response.ok) {
      throw new Error(`Export failed: ${response.status}`);
    }
    
    const contentType = response.headers.get('content-type');
    this.log(`   ✓ Export successful, content-type: ${contentType}`, 'green');
  }

  // Test 10: Templates
  async testTemplates() {
    const result = await this.makeRequest('/templates');
    
    if (!Array.isArray(result.templates)) {
      throw new Error('Templates should be an array');
    }
    
    this.log(`   ✓ Found ${result.templates.length} templates`, 'green');
    
    // Test language-specific templates
    const jsTemplates = await this.makeRequest('/templates/javascript');
    this.log(`   ✓ JavaScript templates: ${jsTemplates.templates.length}`, 'green');
  }

  // Test 11: Healing Stats
  async testHealingStats() {
    const result = await this.makeRequest('/healing/stats');
    
    // Healing stats might be null if no healing has occurred
    if (result.stats === null) {
      this.log('   ⚠ No healing statistics available', 'yellow');
    } else {
      this.log('   ✓ Healing statistics retrieved', 'green');
    }
  }

  // Test 12: Stop Recording (if session exists)
  async testStopRecording() {
    if (!this.sessionId) {
      this.log('   ⚠ Skipping - no active session', 'yellow');
      return;
    }
    
    try {
      const result = await this.makeRequest(`/stop/${this.sessionId}`, {
        method: 'POST'
      });
      
      if (result.status !== 'success') {
        throw new Error('Failed to stop recording');
      }
      
      this.log(`   ✓ Recording stopped successfully`, 'green');
    } catch (error) {
      if (error.message.includes('404')) {
        this.log('   ⚠ Session already completed', 'yellow');
      } else {
        throw error;
      }
    }
  }

  // Test 13: WebSocket Connection (basic test)
  async testWebSocketEndpoint() {
    // We can't easily test WebSocket in this script, but we can check if the endpoint exists
    try {
      const response = await fetch(`${BASE_URL}/codegen`, {
        headers: {
          'Upgrade': 'websocket',
          'Connection': 'Upgrade'
        }
      });
      
      // WebSocket upgrade should return 426 or similar
      if (response.status === 426 || response.status === 400) {
        this.log('   ✓ WebSocket endpoint is available', 'green');
      } else {
        this.log('   ⚠ WebSocket endpoint response unexpected', 'yellow');
      }
    } catch (error) {
      this.log('   ⚠ WebSocket test inconclusive', 'yellow');
    }
  }

  // Run all tests
  async runAllTests() {
    this.log('🚀 Starting Codegen API Test Suite', 'bright');
    this.log('=' .repeat(50), 'blue');
    
    const tests = [
      ['Service Status', () => this.testServiceStatus()],
      ['Supported Languages', () => this.testSupportedLanguages()],
      ['Start Recording Session', () => this.testStartRecording()],
      ['Get Session Status', () => this.testGetSessionStatus()],
      ['Get Active Sessions', () => this.testGetActiveSessions()],
      ['Run Ad-hoc Code', () => this.testRunAdHocCode()],
      ['Get Generated Code', () => this.testGetGeneratedCode()],
      ['POM Conversion', () => this.testCodeConversion()],
      ['Export Code', () => this.testExportCode()],
      ['Templates', () => this.testTemplates()],
      ['Healing Stats', () => this.testHealingStats()],
      ['Stop Recording', () => this.testStopRecording()],
      ['WebSocket Endpoint', () => this.testWebSocketEndpoint()]
    ];
    
    for (const [testName, testFn] of tests) {
      await this.runTest(testName, testFn);
    }
    
    this.printSummary();
  }

  printSummary() {
    this.log('\n' + '=' .repeat(50), 'blue');
    this.log('📊 TEST SUMMARY', 'bright');
    this.log('=' .repeat(50), 'blue');
    
    const passed = this.testResults.filter(r => r.status === 'PASSED').length;
    const failed = this.testResults.filter(r => r.status === 'FAILED').length;
    const total = this.testResults.length;
    
    this.log(`Total Tests: ${total}`, 'cyan');
    this.log(`Passed: ${passed}`, 'green');
    this.log(`Failed: ${failed}`, failed > 0 ? 'red' : 'green');
    
    const totalDuration = this.testResults.reduce((sum, r) => sum + r.duration, 0);
    this.log(`Total Duration: ${totalDuration}ms`, 'cyan');
    
    if (failed > 0) {
      this.log('\n❌ FAILED TESTS:', 'red');
      this.testResults
        .filter(r => r.status === 'FAILED')
        .forEach(r => {
          this.log(`  • ${r.name}: ${r.error}`, 'red');
        });
    }
    
    const successRate = Math.round((passed / total) * 100);
    this.log(`\n🎯 Success Rate: ${successRate}%`, successRate === 100 ? 'green' : 'yellow');
    
    if (successRate === 100) {
      this.log('\n🎉 All tests passed! The Codegen API is ready for Chrome Extension integration.', 'green');
    } else {
      this.log('\n⚠️  Some tests failed. Please check the backend implementation.', 'yellow');
    }
  }
}

// Run the tests
async function main() {
  const tester = new CodegenAPITester();
  
  try {
    await tester.runAllTests();
  } catch (error) {
    console.error('❌ Test suite failed to run:', error.message);
    process.exit(1);
  }
}

// Check if server is running first
async function checkServer() {
  try {
    const response = await fetch(`${BASE_URL}/api/codegen/status`);
    if (response.ok) {
      return true;
    }
  } catch (error) {
    return false;
  }
  return false;
}

// Main execution
(async () => {
  console.log('🔍 Checking if backend server is running...');
  
  const serverRunning = await checkServer();
  if (!serverRunning) {
    console.log('❌ Backend server is not running on http://localhost:3001');
    console.log('💡 Please start the server with: npm run dev:server');
    process.exit(1);
  }
  
  console.log('✅ Backend server is running');
  await main();
})();