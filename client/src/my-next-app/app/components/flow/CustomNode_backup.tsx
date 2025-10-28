/**
 * Custom Node Component for React Flow
 * Displays individual components with their configuration and styling
 */

'use client';

import React from 'react';
import { Handle, Position, NodeProps } from 'reactflow';
import { CustomNodeData } from '../../types';
import { getNodeStyle } from '../../utils/flowUtils';



/**
 * Custom node component that displays component information
 */
export const CustomNode: React.FC<NodeProps<CustomNodeData>> = ({ 
  data, 
  isConnectable, 
  selected 
}) => {
  // Dark theme styles for different categories
  const getDarkNodeStyle = (category: string) => {
    const categoryStyles: Record<string, any> = {
      security: {
        background: 'linear-gradient(135deg, #dc2626 0%, #7f1d1d 100%)',
        borderColor: '#ef4444',
        glowColor: '#ef4444'
      },
      compute: {
        background: 'linear-gradient(135deg, #2563eb 0%, #1e3a8a 100%)',
        borderColor: '#3b82f6',
        glowColor: '#3b82f6'
      },
      network: {
        background: 'linear-gradient(135deg, #059669 0%, #064e3b 100%)',
        borderColor: '#10b981',
        glowColor: '#10b981'
      },
      data: {
        background: 'linear-gradient(135deg, #d97706 0%, #92400e 100%)',
        borderColor: '#f59e0b',
        glowColor: '#f59e0b'
      },
      endpoints: {
        background: 'linear-gradient(135deg, #7c3aed 0%, #581c87 100%)',
        borderColor: '#8b5cf6',
        glowColor: '#8b5cf6'
      },
      infrastructure: {
        background: 'linear-gradient(135deg, #9333ea 0%, #581c87 100%)',
        borderColor: '#a855f7',
        glowColor: '#a855f7'
      },
      default: {
        background: 'linear-gradient(135deg, #374151 0%, #1f2937 100%)',
        borderColor: '#6b7280',
        glowColor: '#6b7280'
      }
    };
    return categoryStyles[category] || categoryStyles.default;
  };

  const style = getDarkNodeStyle(data.category);
  
  return (
    <div 
      className={`
        min-w-[200px] rounded-xl border-2 shadow-2xl transition-all duration-300 relative overflow-hidden
        ${selected ? 'scale-105' : 'hover:scale-102'}
        ${data.configured ? 'border-green-400' : 'border-opacity-50'}
      `}
      style={{ 
        background: style.background,
        borderColor: selected ? '#60a5fa' : (data.configured ? '#22c55e' : style.borderColor),
        boxShadow: selected 
          ? `0 0 30px ${style.glowColor}40, 0 10px 25px rgba(0,0,0,0.5)` 
          : `0 0 20px ${style.glowColor}20, 0 5px 15px rgba(0,0,0,0.3)`
      }}
    >
      {/* Connection handles - Top */}
      <Handle
        type="target"
        position={Position.Top}
        id="top"
        isConnectable={isConnectable}
        className="w-4 h-4 !border-2 !border-gray-800 !-top-2"
        style={{ 
          left: '50%', 
          transform: 'translateX(-50%)',
          background: `linear-gradient(135deg, ${style.glowColor}, ${style.borderColor})`,
          boxShadow: `0 0 10px ${style.glowColor}60`
        }}
      />
      
      {/* Connection handles - Left */}
      <Handle
        type="target"
        position={Position.Left}
        id="left"
        isConnectable={isConnectable}
        className="w-4 h-4 !border-2 !border-gray-800 !-left-2"
        style={{ 
          top: '50%', 
          transform: 'translateY(-50%)',
          background: `linear-gradient(135deg, ${style.glowColor}, ${style.borderColor})`,
          boxShadow: `0 0 10px ${style.glowColor}60`
        }}
      />
      
      {/* Node content */}
      <div className="p-5 relative">
        {/* Glassmorphism overlay */}
        <div className="absolute inset-0 bg-white/10 backdrop-blur-sm rounded-xl"></div>
        
        {/* Content */}
        <div className="relative z-10">
          {/* Header */}
          <div className="flex items-start gap-3 mb-3">
            <div className="text-3xl flex-shrink-0 filter drop-shadow-lg">
              {data.icon}
            </div>
            <div className="flex-1 min-w-0">
              <div className="font-bold text-base text-white truncate mb-1 drop-shadow-sm">
                {data.name}
              </div>
              <div className="text-sm text-gray-300 truncate font-medium opacity-90">
                {data.type.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}
              </div>
            </div>
            <div className="flex flex-col gap-2">
              {data.configured && (
                <div 
                  className="w-3 h-3 bg-green-400 rounded-full animate-pulse shadow-lg" 
                  title="Configured"
                  style={{ boxShadow: '0 0 8px #22c55e60' }}
                />
              )}
              <div 
                className="w-3 h-3 rounded-full shadow-lg"
                style={{ 
                  backgroundColor: style.borderColor,
                  boxShadow: `0 0 8px ${style.glowColor}60`
                }}
                title={data.category.replace(/\b\w/g, l => l.toUpperCase())}
              />
            </div>
          </div>
          
          {/* Description */}
          <div className="text-sm text-gray-200 mb-4 line-clamp-2 opacity-90">
            {data.description}
          </div>
          
          {/* Properties preview */}
          {data.properties && Object.keys(data.properties).length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-semibold text-gray-300 uppercase tracking-wide">
                Configuration
              </div>
              <div className="space-y-1.5 bg-black/20 rounded-lg p-3">
                {Object.entries(data.properties).slice(0, 2).map(([key, value]) => (
                  <div key={key} className="flex justify-between text-xs">
                    <span className="text-gray-300 truncate flex-1 capitalize">
                      {key.replace(/[._]/g, ' ')}:
                    </span>
                    <span className="text-white font-medium ml-2 truncate bg-gray-700/50 px-2 py-0.5 rounded">
                      {typeof value === 'boolean' 
                        ? (value ? '✓ Yes' : '✗ No')
                        : String(value).slice(0, 12) + (String(value).length > 12 ? '...' : '')
                      }
                    </span>
                  </div>
                ))}
                {Object.keys(data.properties).length > 2 && (
                  <div className="text-xs text-gray-400 text-center mt-2 font-medium">
                    +{Object.keys(data.properties).length - 2} more properties...
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
        
        {/* Status indicator */}
        <div className="mt-3 pt-2 border-t border-gray-200">
          <div className="flex items-center justify-between">
            <span className="text-xs text-gray-500">
              {data.category}
            </span>
            <span className={`text-xs px-2 py-1 rounded-full ${
              data.configured 
                ? 'bg-green-100 text-green-800' 
                : 'bg-yellow-100 text-yellow-800'
            }`}>
              {data.configured ? 'Configured' : 'Not Configured'}
            </span>
          </div>
        </div>
      </div>
      
      {/* Connection handles - Right */}
      <Handle
        type="source"
        position={Position.Right}
        id="right"
        isConnectable={isConnectable}
        className="w-4 h-4 !border-2 !border-gray-800 !-right-2"
        style={{ 
          top: '50%', 
          transform: 'translateY(-50%)',
          background: `linear-gradient(135deg, ${style.glowColor}, ${style.borderColor})`,
          boxShadow: `0 0 10px ${style.glowColor}60`
        }}
      />
      
      {/* Connection handles - Bottom */}
      <Handle
        type="source"
        position={Position.Bottom}
        id="bottom"
        isConnectable={isConnectable}
        className="w-4 h-4 !border-2 !border-gray-800 !-bottom-2"
        style={{ 
          left: '50%', 
          transform: 'translateX(-50%)',
          background: `linear-gradient(135deg, ${style.glowColor}, ${style.borderColor})`,
          boxShadow: `0 0 10px ${style.glowColor}60`
        }}
      />
    </div>
  );
};