/**
 * Database Test Panel Component (development only)
 * Checks the optional MongoDB persistence through the app's own API routes.
 * It never talks to the database directly: that code cannot run in a browser.
 */

'use client';

import React, { useState } from 'react';

interface TestResult {
  success: boolean;
  message: string;
  data?: unknown;
}

export default function DatabaseTestPanel() {
  const [results, setResults] = useState<{ [key: string]: TestResult }>({});
  const [isLoading, setIsLoading] = useState(false);
  const [showPanel, setShowPanel] = useState(false);

  const runTest = async (testName: string, testFunction: () => Promise<unknown>) => {
    setIsLoading(true);
    try {
      const result = await testFunction();
      setResults(prev => ({
        ...prev,
        [testName]: {
          success: true,
          message: 'Test completed successfully',
          data: result
        }
      }));
    } catch (error) {
      setResults(prev => ({
        ...prev,
        [testName]: {
          success: false,
          message: error instanceof Error ? error.message : 'Unknown error'
        }
      }));
    }
    setIsLoading(false);
  };

  const testHealthCheck = async () => {
    const response = await fetch('/api/health');
    const data = await response.json();
    if (data.database?.status === 'not_configured') {
      throw new Error('MONGO_URI is not set, so persistence is off. The app still works from browser storage.');
    }
    if (!response.ok) throw new Error(data.database?.error || data.error || 'Health check failed');
    return data;
  };

  const testApiEndpoints = async () => {
    const tests: Array<{ endpoint: string; status: string; data?: unknown; error?: string }> = [];

    // Test each API endpoint
    const endpoints = [
      { name: 'architectures', url: '/api/architectures?user_id=sample_user_123&limit=5' },
      { name: 'attacks', url: '/api/attacks?user_id=sample_user_123&limit=5' },
      { name: 'healing', url: '/api/healing?user_id=sample_user_123&limit=5' }
    ];
    
    for (const endpoint of endpoints) {
      try {
        const response = await fetch(endpoint.url);
        const data = await response.json();
        tests.push({
          endpoint: endpoint.name,
          status: response.ok ? 'success' : `failed (HTTP ${response.status})`,
          data: data
        });
      } catch (error) {
        tests.push({
          endpoint: endpoint.name,
          status: 'error',
          error: error instanceof Error ? error.message : 'Unknown error'
        });
      }
    }

    const failed = tests.filter(test => test.status !== 'success');
    if (failed.length > 0) {
      throw new Error(
        failed.map(test => `${test.endpoint}: ${test.error || test.status}`).join('; ')
      );
    }
    return tests;
  };

  const clearResults = () => {
    setResults({});
  };

  if (!showPanel) {
    return (
      <div className="fixed right-[316px] top-[68px] z-30">
        <button
          type="button"
          onClick={() => setShowPanel(true)}
          title="Development only: test the MongoDB routes"
          className="rounded-md border border-dashed border-line-strong bg-surface/80 px-2.5 py-1 text-[11px] text-zinc-500 backdrop-blur transition-colors hover:text-zinc-200"
        >
          Dev · DB tests
        </button>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <div className="bg-white text-gray-900 rounded-lg shadow-xl w-full max-w-4xl max-h-[90vh] overflow-auto">
        <div className="p-6">
          <div className="flex justify-between items-center mb-6">
            <h2 className="text-2xl font-bold text-gray-800">🧪 Database Test Panel</h2>
            <button
              onClick={() => setShowPanel(false)}
              className="text-gray-500 hover:text-gray-700 text-xl"
            >
              ✕
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
            <button
              onClick={() => runTest('health', testHealthCheck)}
              disabled={isLoading}
              className="bg-green-600 hover:bg-green-700 disabled:bg-gray-400 text-white px-4 py-3 rounded-lg"
            >
              🏥 Health Check
            </button>

            <button
              onClick={() => runTest('api', testApiEndpoints)}
              disabled={isLoading}
              className="bg-blue-600 hover:bg-blue-700 disabled:bg-gray-400 text-white px-4 py-3 rounded-lg"
            >
              🌐 Test API Endpoints
            </button>

          </div>

          <div className="flex gap-4 mb-6">
            <button
              onClick={clearResults}
              className="bg-gray-600 hover:bg-gray-700 text-white px-4 py-2 rounded-lg"
            >
              🗑️ Clear Results
            </button>
            {isLoading && (
              <div className="flex items-center text-blue-600">
                <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-blue-600 mr-2"></div>
                Running test...
              </div>
            )}
          </div>

          <div className="space-y-4">
            {Object.entries(results).map(([testName, result]) => (
              <div
                key={testName}
                className={`p-4 rounded-lg border ${
                  result.success
                    ? 'bg-green-50 border-green-200'
                    : 'bg-red-50 border-red-200'
                }`}
              >
                <div className="flex items-center mb-2">
                  <span className={`mr-2 ${result.success ? 'text-green-600' : 'text-red-600'}`}>
                    {result.success ? '✅' : '❌'}
                  </span>
                  <h3 className="font-semibold text-gray-800 capitalize">{testName} Test</h3>
                </div>
                <p className={`text-sm ${result.success ? 'text-green-700' : 'text-red-700'}`}>
                  {result.message}
                </p>
                {result.data !== undefined && (
                  <details className="mt-2">
                    <summary className="cursor-pointer text-sm text-gray-600 hover:text-gray-800">
                      View Details
                    </summary>
                    <pre className="mt-2 p-2 bg-gray-100 rounded text-xs overflow-auto max-h-40">
                      {JSON.stringify(result.data, null, 2)}
                    </pre>
                  </details>
                )}
              </div>
            ))}
          </div>

          {Object.keys(results).length === 0 && (
            <div className="text-center text-gray-500 py-8">
              Click a test button above to start testing the database functionality.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}