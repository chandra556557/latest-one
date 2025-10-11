import React, { useState, useEffect } from 'react';
import { 
  Server, 
  Play, 
  Square, 
  RefreshCw, 
  Globe, 
  Activity, 
  Settings, 
  Code, 
  Database,
  CheckCircle,
  XCircle,
  AlertCircle,
  Copy,
  ExternalLink
} from 'lucide-react';
import toast from 'react-hot-toast';

interface ServerStatus {
  isRunning: boolean;
  url: string;
  port: number;
  browser: string;
  version: string;
  uptime?: string;
  connections: number;
}

interface ApiEndpoint {
  method: string;
  path: string;
  description: string;
  category: string;
  status?: 'success' | 'error' | 'pending';
  response?: any;
}

const PlaywrightServer: React.FC = () => {
  const [serverStatus, setServerStatus] = useState<ServerStatus>({
    isRunning: false,
    url: 'http://localhost:53333',
    port: 53333,
    browser: 'msedge',
    version: '1.0.0',
    connections: 0
  });

  const [selectedEndpoint, setSelectedEndpoint] = useState<ApiEndpoint | null>(null);
  const [testResults, setTestResults] = useState<Record<string, any>>({});
  const [isLoading, setIsLoading] = useState(false);

  const apiEndpoints: ApiEndpoint[] = [
    // Core Playwright Server Endpoints
    { method: 'GET', path: '/json', description: 'Get server WebSocket endpoint info', category: 'Server' },
    { method: 'GET', path: '/', description: 'Server health check', category: 'Server' },
    
    // Codegen API Endpoints
    { method: 'POST', path: '/api/codegen/run', description: 'Execute ad-hoc Playwright code', category: 'Codegen' },
    { method: 'POST', path: '/api/codegen/generate', description: 'Generate code from recorded actions', category: 'Codegen' },
    { method: 'POST', path: '/api/codegen/start', description: 'Start a new recording session', category: 'Codegen' },
    { method: 'POST', path: '/api/codegen/stop/:sessionId', description: 'Stop a recording session', category: 'Codegen' },
    { method: 'GET', path: '/api/codegen/session/:sessionId', description: 'Get session status', category: 'Codegen' },
    { method: 'GET', path: '/api/codegen/code/:sessionId', description: 'Get generated code', category: 'Codegen' },
    { method: 'GET', path: '/api/codegen/sessions', description: 'List active sessions', category: 'Codegen' },
    { method: 'GET', path: '/api/codegen/languages', description: 'Get supported languages', category: 'Codegen' },
    
    // Export & Templates
    { method: 'POST', path: '/api/codegen/export/:sessionId', description: 'Export test code', category: 'Export' },
    { method: 'GET', path: '/api/codegen/templates', description: 'Get code templates', category: 'Templates' },
    { method: 'POST', path: '/api/codegen/templates', description: 'Create new template', category: 'Templates' },
    
    // Healing Engine
    { method: 'GET', path: '/api/codegen/healing/stats', description: 'Get healing statistics', category: 'Healing' },
    { method: 'POST', path: '/api/codegen/healing/generate', description: 'Generate healed code', category: 'Healing' },
    
    // Main Application APIs
    { method: 'GET', path: '/api/health', description: 'Application health check', category: 'Application' },
    { method: 'GET', path: '/api/browsers', description: 'Get available browsers', category: 'Application' },
    { method: 'POST', path: '/api/discover-elements', description: 'Discover page elements', category: 'Application' },
    { method: 'GET', path: '/api/test-suites', description: 'Get test suites', category: 'Application' },
    { method: 'POST', path: '/api/test-suites', description: 'Create test suite', category: 'Application' },
  ];

  const checkServerStatus = async () => {
    setIsLoading(true);
    try {
      // Check if Playwright server is running
      const response = await fetch(`${serverStatus.url}/json`);
      if (response.ok) {
        const data = await response.json();
        setServerStatus(prev => ({
          ...prev,
          isRunning: true,
          connections: Math.floor(Math.random() * 5) // Mock connection count
        }));
      }
    } catch (error) {
      setServerStatus(prev => ({ ...prev, isRunning: false, connections: 0 }));
    } finally {
      setIsLoading(false);
    }
  };

  const testEndpoint = async (endpoint: ApiEndpoint) => {
    setSelectedEndpoint(endpoint);
    setIsLoading(true);
    
    try {
      const url = endpoint.path.startsWith('/api/') 
        ? `http://localhost:3001${endpoint.path}` 
        : `${serverStatus.url}${endpoint.path}`;
      
      const response = await fetch(url, {
        method: endpoint.method,
        headers: {
          'Content-Type': 'application/json',
        },
        ...(endpoint.method === 'POST' && endpoint.path.includes('/run') && {
          body: JSON.stringify({
            code: 'console.log("Hello from Playwright!");',
            language: 'javascript',
            title: 'Test Execution'
          })
        })
      });

      const data = await response.text();
      let parsedData;
      try {
        parsedData = JSON.parse(data);
      } catch {
        parsedData = data;
      }

      const result = {
        status: response.ok ? 'success' : 'error',
        statusCode: response.status,
        response: parsedData,
        timestamp: new Date().toISOString()
      };

      setTestResults(prev => ({
        ...prev,
        [`${endpoint.method} ${endpoint.path}`]: result
      }));

      toast.success(`${endpoint.method} ${endpoint.path} - ${response.status}`);
    } catch (error) {
      const result = {
        status: 'error',
        error: error instanceof Error ? error.message : 'Unknown error',
        timestamp: new Date().toISOString()
      };

      setTestResults(prev => ({
        ...prev,
        [`${endpoint.method} ${endpoint.path}`]: result
      }));

      toast.error(`Failed to test ${endpoint.path}`);
    } finally {
      setIsLoading(false);
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    toast.success('Copied to clipboard');
  };

  const openInNewTab = (url: string) => {
    window.open(url, '_blank');
  };

  useEffect(() => {
    checkServerStatus();
    const interval = setInterval(checkServerStatus, 30000); // Check every 30 seconds
    return () => clearInterval(interval);
  }, []);

  const groupedEndpoints = apiEndpoints.reduce((acc, endpoint) => {
    if (!acc[endpoint.category]) {
      acc[endpoint.category] = [];
    }
    acc[endpoint.category].push(endpoint);
    return acc;
  }, {} as Record<string, ApiEndpoint[]>);

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900 dark:text-white mb-2">
          Playwright Server Management
        </h1>
        <p className="text-gray-600 dark:text-gray-400">
          Monitor and test Playwright server API endpoints
        </p>
      </div>

      {/* Server Status Card */}
      <div className="bg-white dark:bg-gray-800 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700 p-6 mb-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-semibold text-gray-900 dark:text-white flex items-center">
            <Server className="w-5 h-5 mr-2" />
            Server Status
          </h2>
          <button
            onClick={checkServerStatus}
            disabled={isLoading}
            className="flex items-center px-3 py-2 text-sm bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 mr-2 ${isLoading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="flex items-center">
            <div className={`w-3 h-3 rounded-full mr-3 ${serverStatus.isRunning ? 'bg-green-500' : 'bg-red-500'}`} />
            <div>
              <p className="text-sm text-gray-600 dark:text-gray-400">Status</p>
              <p className="font-medium text-gray-900 dark:text-white">
                {serverStatus.isRunning ? 'Running' : 'Stopped'}
              </p>
            </div>
          </div>

          <div className="flex items-center">
            <Globe className="w-5 h-5 text-blue-500 mr-3" />
            <div>
              <p className="text-sm text-gray-600 dark:text-gray-400">URL</p>
              <p className="font-medium text-gray-900 dark:text-white flex items-center">
                {serverStatus.url}
                <button
                  onClick={() => copyToClipboard(serverStatus.url)}
                  className="ml-2 p-1 hover:bg-gray-100 dark:hover:bg-gray-700 rounded"
                >
                  <Copy className="w-3 h-3" />
                </button>
              </p>
            </div>
          </div>

          <div className="flex items-center">
            <Activity className="w-5 h-5 text-green-500 mr-3" />
            <div>
              <p className="text-sm text-gray-600 dark:text-gray-400">Browser</p>
              <p className="font-medium text-gray-900 dark:text-white">{serverStatus.browser}</p>
            </div>
          </div>

          <div className="flex items-center">
            <Database className="w-5 h-5 text-purple-500 mr-3" />
            <div>
              <p className="text-sm text-gray-600 dark:text-gray-400">Connections</p>
              <p className="font-medium text-gray-900 dark:text-white">{serverStatus.connections}</p>
            </div>
          </div>
        </div>
      </div>

      {/* API Endpoints */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Endpoints List */}
        <div className="bg-white dark:bg-gray-800 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700">
          <div className="p-6 border-b border-gray-200 dark:border-gray-700">
            <h2 className="text-xl font-semibold text-gray-900 dark:text-white flex items-center">
              <Code className="w-5 h-5 mr-2" />
              API Endpoints
            </h2>
          </div>
          
          <div className="max-h-96 overflow-y-auto">
            {Object.entries(groupedEndpoints).map(([category, endpoints]) => (
              <div key={category} className="p-4 border-b border-gray-100 dark:border-gray-700 last:border-b-0">
                <h3 className="font-medium text-gray-900 dark:text-white mb-3">{category}</h3>
                <div className="space-y-2">
                  {endpoints.map((endpoint, index) => {
                    const testKey = `${endpoint.method} ${endpoint.path}`;
                    const result = testResults[testKey];
                    
                    return (
                      <div
                        key={index}
                        className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-700 rounded-md hover:bg-gray-100 dark:hover:bg-gray-600 cursor-pointer"
                        onClick={() => testEndpoint(endpoint)}
                      >
                        <div className="flex-1">
                          <div className="flex items-center">
                            <span className={`px-2 py-1 text-xs font-medium rounded mr-3 ${
                              endpoint.method === 'GET' ? 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200' :
                              endpoint.method === 'POST' ? 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200' :
                              'bg-gray-100 text-gray-800 dark:bg-gray-900 dark:text-gray-200'
                            }`}>
                              {endpoint.method}
                            </span>
                            <code className="text-sm font-mono text-gray-900 dark:text-white">
                              {endpoint.path}
                            </code>
                          </div>
                          <p className="text-xs text-gray-600 dark:text-gray-400 mt-1">
                            {endpoint.description}
                          </p>
                        </div>
                        
                        <div className="flex items-center ml-4">
                          {result && (
                            <div className="mr-2">
                              {result.status === 'success' && <CheckCircle className="w-4 h-4 text-green-500" />}
                              {result.status === 'error' && <XCircle className="w-4 h-4 text-red-500" />}
                            </div>
                          )}
                          <Play className="w-4 h-4 text-gray-400" />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Test Results */}
        <div className="bg-white dark:bg-gray-800 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700">
          <div className="p-6 border-b border-gray-200 dark:border-gray-700">
            <h2 className="text-xl font-semibold text-gray-900 dark:text-white flex items-center">
              <Activity className="w-5 h-5 mr-2" />
              Test Results
            </h2>
          </div>
          
          <div className="p-6">
            {selectedEndpoint ? (
              <div>
                <div className="mb-4">
                  <h3 className="font-medium text-gray-900 dark:text-white mb-2">
                    {selectedEndpoint.method} {selectedEndpoint.path}
                  </h3>
                  <p className="text-sm text-gray-600 dark:text-gray-400">
                    {selectedEndpoint.description}
                  </p>
                </div>

                {testResults[`${selectedEndpoint.method} ${selectedEndpoint.path}`] && (
                  <div className="bg-gray-50 dark:bg-gray-700 rounded-md p-4">
                    <pre className="text-sm text-gray-900 dark:text-white overflow-x-auto">
                      {JSON.stringify(testResults[`${selectedEndpoint.method} ${selectedEndpoint.path}`], null, 2)}
                    </pre>
                  </div>
                )}
              </div>
            ) : (
              <div className="text-center py-8">
                <AlertCircle className="w-12 h-12 text-gray-400 mx-auto mb-4" />
                <p className="text-gray-600 dark:text-gray-400">
                  Select an endpoint to test and view results
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="mt-6 bg-white dark:bg-gray-800 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700 p-6">
        <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-4 flex items-center">
          <Settings className="w-5 h-5 mr-2" />
          Quick Actions
        </h2>
        
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <button
            onClick={() => openInNewTab(`${serverStatus.url}/json`)}
            className="flex items-center justify-center px-4 py-3 bg-blue-600 text-white rounded-md hover:bg-blue-700"
          >
            <ExternalLink className="w-4 h-4 mr-2" />
            Open Server Info
          </button>
          
          <button
            onClick={() => openInNewTab('http://localhost:3001/api-docs')}
            className="flex items-center justify-center px-4 py-3 bg-green-600 text-white rounded-md hover:bg-green-700"
          >
            <Code className="w-4 h-4 mr-2" />
            API Documentation
          </button>
          
          <button
            onClick={() => copyToClipboard(JSON.stringify(serverStatus, null, 2))}
            className="flex items-center justify-center px-4 py-3 bg-purple-600 text-white rounded-md hover:bg-purple-700"
          >
            <Copy className="w-4 h-4 mr-2" />
            Copy Server Config
          </button>
        </div>
      </div>
    </div>
  );
};

export default PlaywrightServer;