/**
 * Simple VM Attack Simulation Modal
 * Clean interface for VM attack scenarios without Docker complexity
 */

import React, { useState, useEffect } from 'react';

// Simple Card Components (inline to avoid import issues)
const Card = ({ children, className = "", onClick }: any) => (
  <div className={`bg-gray-800 border border-gray-700 rounded-lg ${className}`} onClick={onClick}>
    {children}
  </div>
);

const CardHeader = ({ children }: any) => (
  <div className="p-4 border-b border-gray-700">
    {children}
  </div>
);

const CardTitle = ({ children, className = "" }: any) => (
  <h3 className={`text-lg font-semibold text-white ${className}`}>
    {children}
  </h3>
);

const CardContent = ({ children, className = "" }: any) => (
  <div className={`p-4 ${className}`}>
    {children}
  </div>
);

// Simple VM Attack API Configuration
const VM_ATTACK_API = 'http://localhost:5000/api';

interface VMAttackScenario {
  id: string;
  name: string;
  description: string;
  category: string;
  severity: string;
  success_probability: number;
  estimated_duration: string;
  affected_components: string[];
}

interface VMAttackModalProps {
  isOpen: boolean;
  onClose: () => void;
  architecture: any;
}

const VMAttackModal: React.FC<VMAttackModalProps> = ({ isOpen, onClose, architecture }) => {
  const [vmScenarios, setVmScenarios] = useState<VMAttackScenario[]>([]);
  const [selectedScenario, setSelectedScenario] = useState<VMAttackScenario | null>(null);
  const [attackConfig, setAttackConfig] = useState({
    intensity: 'medium',
    stealth_level: 'normal',
    speed: 'normal',
    scope: 'multiple_targets'
  });
  const [loading, setLoading] = useState(false);
  const [executing, setExecuting] = useState(false);
  const [executionResult, setExecutionResult] = useState<any>(null);
  const [canvasUpdates, setCanvasUpdates] = useState<any>({});

  // Load VM attack scenarios
  const loadAttackScenarios = async () => {
    if (!architecture) return;
    
    setLoading(true);
    try {
      const response = await fetch(`${VM_ATTACK_API}/vm-attack-scenarios`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ architecture })
      });
      
      if (response.ok) {
        const data = await response.json();
        setVmScenarios(data.scenarios || []);
        console.log(`✅ Loaded ${data.scenarios?.length || 0} VM attack scenarios`);
      } else {
        console.error('Failed to load VM attack scenarios');
      }
    } catch (error) {
      console.error('Error loading VM attack scenarios:', error);
    } finally {
      setLoading(false);
    }
  };

  // Execute VM attack
  const executeAttack = async (scenario: VMAttackScenario) => {
    setExecuting(true);
    setSelectedScenario(scenario);
    
    try {
      const response = await fetch(`${VM_ATTACK_API}/vm-attack-execute`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          architecture,
          attack_id: scenario.id,
          config: attackConfig
        })
      });
      
      if (response.ok) {
        const result = await response.json();
        setExecutionResult(result);
        setCanvasUpdates(result.canvas_updates || {});
        console.log('✅ VM Attack executed:', result);
      } else {
        console.error('VM Attack execution failed');
      }
    } catch (error) {
      console.error('Error executing VM attack:', error);
    } finally {
      setExecuting(false);
    }
  };

  // Load scenarios when modal opens
  useEffect(() => {
    if (isOpen) {
      loadAttackScenarios();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const getSeverityColor = (severity: string) => {
    switch (severity?.toUpperCase()) {
      case 'CRITICAL': return 'bg-red-500 text-white';
      case 'HIGH': return 'bg-orange-500 text-white';
      case 'MEDIUM': return 'bg-yellow-500 text-black';
      case 'LOW': return 'bg-green-500 text-white';
      default: return 'bg-gray-500 text-white';
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-gray-900 rounded-lg shadow-xl max-w-6xl w-full max-h-[90vh] overflow-auto">
        <div className="p-6 border-b border-gray-700">
          <div className="flex justify-between items-center">
            <h2 className="text-xl font-bold text-white flex items-center gap-2">
              🎯 VM Attack Simulation
              <span className="text-sm font-normal text-gray-400">
                Interactive Attack Scenarios
              </span>
            </h2>
            <button
              onClick={onClose}
              className="text-gray-400 hover:text-white transition-colors"
            >
              ✕
            </button>
          </div>
        </div>

        <div className="p-6 space-y-6">
          
          {/* Attack Scenarios */}
          {!selectedScenario && (
            <Card className="bg-gray-800 border-gray-700">
              <CardHeader>
                <CardTitle className="text-white flex items-center justify-between">
                  <span>🔥 Available Attack Scenarios</span>
                  <span className="text-sm font-normal text-gray-400">
                    {vmScenarios.length} scenarios
                  </span>
                </CardTitle>
              </CardHeader>
              <CardContent>
                {loading ? (
                  <div className="flex justify-center py-8">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-h-96 overflow-y-auto">
                    {vmScenarios.map((scenario) => (
                      <Card 
                        key={scenario.id}
                        className="bg-gray-700 border-gray-600 cursor-pointer hover:bg-gray-600 transition-colors"
                        onClick={() => setSelectedScenario(scenario)}
                      >
                        <CardContent className="p-4">
                          <div className="flex items-start justify-between mb-2">
                            <h4 className="font-medium text-sm text-white">{scenario.name}</h4>
                            <span className={`px-2 py-1 rounded text-xs ${getSeverityColor(scenario.severity)}`}>
                              {scenario.severity}
                            </span>
                          </div>
                          <p className="text-xs text-gray-400 mb-3">
                            {scenario.description}
                          </p>
                          <div className="grid grid-cols-2 gap-2 text-xs">
                            <div>
                              <span className="font-medium text-gray-300">Duration:</span>
                              <br />
                              <span className="text-gray-400">{scenario.estimated_duration}</span>
                            </div>
                            <div>
                              <span className="font-medium text-gray-300">Success:</span>
                              <br />
                              <span className="text-gray-400">{(scenario.success_probability * 100).toFixed(0)}%</span>
                            </div>
                          </div>
                          <div className="mt-2">
                            <span className="px-2 py-1 bg-blue-600 text-white rounded text-xs">
                              {scenario.category}
                            </span>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* Attack Configuration */}
          {selectedScenario && !executionResult && (
            <Card className="bg-gray-800 border-gray-700">
              <CardHeader>
                <CardTitle className="text-white flex items-center justify-between">
                  <span>⚙️ Configure: {selectedScenario.name}</span>
                  <button
                    onClick={() => setSelectedScenario(null)}
                    className="text-gray-400 hover:text-white text-sm"
                  >
                    ← Back
                  </button>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* Attack Description */}
                <div className="p-4 bg-gray-700 rounded-lg">
                  <p className="text-gray-300">{selectedScenario.description}</p>
                  <div className="mt-2 text-sm text-gray-400">
                    <span className="font-medium">Affects:</span> {selectedScenario.affected_components.join(', ')}
                  </div>
                </div>

                {/* Configuration Options */}
                <div className="grid grid-cols-2 gap-4">
                  {/* Intensity */}
                  <div>
                    <label className="block text-sm font-medium text-gray-300 mb-2">Attack Intensity</label>
                    <div className="grid grid-cols-3 gap-1">
                      {['low', 'medium', 'high'].map((level) => (
                        <button
                          key={level}
                          onClick={() => setAttackConfig({...attackConfig, intensity: level})}
                          className={`px-3 py-2 rounded text-xs font-medium ${
                            attackConfig.intensity === level 
                              ? 'bg-blue-600 text-white' 
                              : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
                          }`}
                        >
                          {level.charAt(0).toUpperCase() + level.slice(1)}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Stealth Level */}
                  <div>
                    <label className="block text-sm font-medium text-gray-300 mb-2">Stealth Level</label>
                    <div className="grid grid-cols-3 gap-1">
                      {['noisy', 'normal', 'stealthy'].map((level) => (
                        <button
                          key={level}
                          onClick={() => setAttackConfig({...attackConfig, stealth_level: level})}
                          className={`px-3 py-2 rounded text-xs font-medium ${
                            attackConfig.stealth_level === level 
                              ? 'bg-blue-600 text-white' 
                              : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
                          }`}
                        >
                          {level.charAt(0).toUpperCase() + level.slice(1)}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Execute Button */}
                <div className="pt-4 border-t border-gray-600">
                  <button 
                    onClick={() => executeAttack(selectedScenario)}
                    disabled={executing}
                    className="w-full bg-red-600 hover:bg-red-700 disabled:bg-gray-600 text-white px-4 py-3 rounded-lg font-medium transition-colors"
                  >
                    {executing ? (
                      <span className="flex items-center justify-center gap-2">
                        <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                        Executing Attack...
                      </span>
                    ) : (
                      '🚀 Execute Attack Simulation'
                    )}
                  </button>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Execution Results */}
          {executionResult && (
            <Card className="bg-gray-800 border-gray-700">
              <CardHeader>
                <CardTitle className="text-white flex items-center justify-between">
                  <span>📊 Attack Results: {selectedScenario?.name}</span>
                  <div className="flex gap-2">
                    <button
                      onClick={() => {
                        setExecutionResult(null);
                        setSelectedScenario(null);
                      }}
                      className="text-gray-400 hover:text-white text-sm"
                    >
                      ← New Attack
                    </button>
                  </div>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {/* Attack Status */}
                  <div className="grid grid-cols-3 gap-4">
                    <div className="text-center p-3 bg-gray-700 rounded-lg">
                      <div className="text-2xl mb-1">
                        {executionResult.success ? '✅' : '❌'}
                      </div>
                      <div className="text-sm text-gray-300">
                        {executionResult.success ? 'Success' : 'Failed'}
                      </div>
                    </div>
                    <div className="text-center p-3 bg-gray-700 rounded-lg">
                      <div className="text-lg font-bold text-white mb-1">
                        {executionResult.compromised_nodes?.length || 0}
                      </div>
                      <div className="text-sm text-gray-300">Compromised</div>
                    </div>
                    <div className="text-center p-3 bg-gray-700 rounded-lg">
                      <div className="text-lg font-bold text-white mb-1">
                        {executionResult.attack_timeline?.length || 0}
                      </div>
                      <div className="text-sm text-gray-300">Steps</div>
                    </div>
                  </div>

                  {/* Attack Timeline */}
                  {executionResult.attack_timeline && (
                    <div>
                      <h4 className="text-white font-medium mb-2">Attack Timeline</h4>
                      <div className="space-y-2 max-h-48 overflow-y-auto">
                        {executionResult.attack_timeline.map((step: string, index: number) => (
                          <div key={index} className="text-sm text-gray-300 p-2 bg-gray-700 rounded">
                            <span className="text-blue-400">Step {index + 1}:</span> {step}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Canvas Update Note */}
                  {Object.keys(canvasUpdates).length > 0 && (
                    <div className="p-3 bg-blue-900 border border-blue-600 rounded-lg">
                      <div className="text-blue-200 font-medium">Canvas Updated</div>
                      <div className="text-blue-300 text-sm">
                        Check your architecture canvas for real-time node status changes
                      </div>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          )}

        </div>
      </div>
    </div>
  );
};

export default VMAttackModal;