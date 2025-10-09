import fetch from 'node-fetch';

async function testChromeConnection() {
    console.log('Testing Chrome Extension Connection to Backend...\n');
    
    try {
        // Test 1: Check if server is running
        console.log('1. Testing server health endpoint...');
        const healthResponse = await fetch('http://localhost:3001/api/health');
        const healthData = await healthResponse.json();
        console.log('✓ Server is running:', healthData);
        
        // Test 2: Check CORS headers
        console.log('\n2. Testing CORS headers...');
        const corsResponse = await fetch('http://localhost:3001/api/health', {
            method: 'OPTIONS',
            headers: {
                'Origin': 'chrome-extension://test-extension-id',
                'Access-Control-Request-Method': 'POST',
                'Access-Control-Request-Headers': 'Content-Type'
            }
        });
        
        console.log('CORS Response Status:', corsResponse.status);
        console.log('CORS Headers:');
        corsResponse.headers.forEach((value, key) => {
            if (key.toLowerCase().includes('access-control')) {
                console.log(`  ${key}: ${value}`);
            }
        });
        
        // Test 3: Test codegen endpoint
        console.log('\n3. Testing codegen endpoint...');
        const codegenResponse = await fetch('http://localhost:3001/api/codegen/start', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Origin': 'chrome-extension://test-extension-id'
            },
            body: JSON.stringify({
                url: 'http://localhost:3001/codegen-demo.html',
                useNativeRecording: true,
                language: 'javascript'
            })
        });
        
        if (codegenResponse.ok) {
            const codegenData = await codegenResponse.json();
            console.log('✓ Codegen endpoint accessible:', codegenData);
        } else {
            console.log('✗ Codegen endpoint failed:', codegenResponse.status, codegenResponse.statusText);
        }
        
    } catch (error) {
        console.error('Connection test failed:', error.message);
        
        // Additional diagnostics
        console.log('\nDiagnostics:');
        console.log('- Make sure the server is running on port 3001');
        console.log('- Check if Windows Firewall is blocking the connection');
        console.log('- Verify Chrome extension has proper host permissions');
        console.log('- Check if antivirus software is blocking localhost connections');
    }
}

testChromeConnection();