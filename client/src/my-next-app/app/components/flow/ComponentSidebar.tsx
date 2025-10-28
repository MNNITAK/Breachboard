/**
 * Component Sidebar
 * Displays categorized components that can be dragged onto the canvas
 * Supports search and filtering functionality
 */

'use client';

import React, { useState, useMemo } from 'react';
import { ComponentCategory, ComponentConfiguration } from '../../types';
import { useComponentRegistry } from '../../utils/componentRegistry';
import { Button } from '../ui/button';

interface ComponentSidebarProps {
  className?: string;
}

interface DraggableComponentProps {
  component: ComponentConfiguration;
  onDragStart: (component: ComponentConfiguration) => void;
}

/**
 * Individual draggable component item
 */
const DraggableComponent: React.FC<DraggableComponentProps> = ({ 
  component, 
  onDragStart 
}) => {
  const handleDragStart = (e: React.DragEvent) => {
    // Set drag data for drop handling
    e.dataTransfer.setData('application/reactflow', JSON.stringify({
      type: 'component',
      componentType: component.component_type,
      componentConfig: component
    }));
    
    // Call parent handler
    onDragStart(component);
  };

  return (
    <div
      draggable
      onDragStart={handleDragStart}
      className="flex items-center gap-3 p-3 rounded-lg border-2 border-dashed border-gray-200 hover:border-blue-400 hover:bg-blue-50 cursor-grab active:cursor-grabbing transition-all duration-200 group"
    >
      <div className="text-2xl flex-shrink-0">
        {component.icon}
      </div>
      <div className="flex-1 min-w-0">
        <div className="font-medium text-sm text-gray-900 truncate">
          {component.component_type.replace(/_/g, ' ').toUpperCase()}
        </div>
        <div className="text-xs text-gray-500 truncate">
          {component.description}
        </div>
      </div>
      <div className="opacity-0 group-hover:opacity-100 transition-opacity">
        <div className="w-2 h-2 bg-blue-500 rounded-full"></div>
      </div>
    </div>
  );
};

/**
 * Category section with collapsible components
 */
interface CategorySectionProps {
  category: ComponentCategory;
  isExpanded: boolean;
  onToggle: () => void;
  onComponentDragStart: (component: ComponentConfiguration) => void;
}

const CategorySection: React.FC<CategorySectionProps> = ({
  category,
  isExpanded,
  onToggle,
  onComponentDragStart
}) => {
  return (
    <div className="border border-gray-200 rounded-lg overflow-hidden">
      <button
        onClick={onToggle}
        className="w-full flex items-center gap-3 p-4 bg-gray-50 hover:bg-gray-100 transition-colors"
      >
        <span className="text-lg">{category.icon}</span>
        <span className="flex-1 text-left font-medium text-gray-900">
          {category.name}
        </span>
        <span className="text-xs bg-blue-100 text-blue-800 px-2 py-1 rounded-full">
          {category.components.length}
        </span>
        {isExpanded ? (
          <span className="text-gray-500">▼</span>
        ) : (
          <span className="text-gray-500">▶</span>
        )}
      </button>
      
      {isExpanded && (
        <div className="p-3 space-y-2 bg-white">
          {category.components.map((component) => (
            <DraggableComponent
              key={component.component_type}
              component={component}
              onDragStart={onComponentDragStart}
            />
          ))}
        </div>
      )}
    </div>
  );
};

/**
 * Main sidebar component
 */
export const ComponentSidebar: React.FC<ComponentSidebarProps> = ({ 
  className 
}) => {
  const { getComponentsByCategory, searchComponents } = useComponentRegistry();
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedCategories, setExpandedCategories] = useState<Set<string>>(new Set());
  const [draggedComponent, setDraggedComponent] = useState<ComponentConfiguration | null>(null);

  // Get categories and filter based on search
  const categories = useMemo(() => {
    const allCategories = getComponentsByCategory();
    
    const categoryIcons: Record<string, string> = {
      cloud: "☁️",
      security: "🛡️",
      network: "🌐",
      compute: "💻",
      data: "💾",
      endpoints: "📱",
      specialized: "⚙️",
      infrastructure: "🏗️"
    };
    
    if (!searchQuery.trim()) {
      return Object.entries(allCategories).map(([categoryName, components]) => ({
        id: categoryName,
        name: categoryName.charAt(0).toUpperCase() + categoryName.slice(1),
        icon: categoryIcons[categoryName] || "📋",
        components: components
      }));
    }
    
    // Search across all components
    const searchResults = searchComponents(searchQuery);
    const searchCategories: Record<string, ComponentConfiguration[]> = {};
    
    searchResults.forEach((component: ComponentConfiguration) => {
      if (!searchCategories[component.category]) {
        searchCategories[component.category] = [];
      }
      searchCategories[component.category].push(component);
    });

    return Object.entries(searchCategories)
      .map(([categoryName, components]) => ({
        id: categoryName,
        name: categoryName.charAt(0).toUpperCase() + categoryName.slice(1),
        icon: categoryIcons[categoryName] || "📋",
        components: components
      }))
      .filter((category: any) => category.components.length > 0);
  }, [getComponentsByCategory, searchComponents, searchQuery]);

  // Toggle category expansion
  const toggleCategory = (categoryId: string) => {
    const newExpanded = new Set(expandedCategories);
    if (newExpanded.has(categoryId)) {
      newExpanded.delete(categoryId);
    } else {
      newExpanded.add(categoryId);
    }
    setExpandedCategories(newExpanded);
  };

  // Expand all categories
  const expandAll = () => {
    setExpandedCategories(new Set(categories.map(cat => cat.id)));
  };

  // Collapse all categories
  const collapseAll = () => {
    setExpandedCategories(new Set());
  };

  // Handle component drag start
  const handleComponentDragStart = (component: ComponentConfiguration) => {
    setDraggedComponent(component);
  };

  // Handle drag end
  const handleDragEnd = () => {
    setDraggedComponent(null);
  };

  return (
    <div 
      className={`w-80 bg-white border-r border-gray-200 flex flex-col h-full ${className}`}
      onDragEnd={handleDragEnd}
    >
      {/* Header */}
      <div className="p-4 border-b border-gray-200 bg-white">
        <h2 className="text-lg font-semibold text-gray-900 mb-4">
          Components
        </h2>
        
        {/* Search */}
        <div className="relative mb-4">
          <span className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400">🔍</span>
          <input
            type="text"
            placeholder="Search components..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          />
        </div>
        
        {/* Controls */}
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={expandAll}
            className="flex-1"
          >
            Expand All
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={collapseAll}
            className="flex-1"
          >
            Collapse All
          </Button>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-4">
        {categories.length === 0 ? (
          <div className="text-center py-8 text-gray-500">
            <div className="text-3xl mb-2">🔍</div>
            <p>No components found</p>
            {searchQuery && (
              <p className="text-sm">Try a different search term</p>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {categories.map((category) => (
              <CategorySection
                key={category.id}
                category={category}
                isExpanded={expandedCategories.has(category.id)}
                onToggle={() => toggleCategory(category.id)}
                onComponentDragStart={handleComponentDragStart}
              />
            ))}
          </div>
        )}
      </div>

      {/* Footer with drag hint */}
      <div className="p-4 border-t border-gray-200 bg-gray-50">
        <div className="text-xs text-gray-600 text-center">
          {draggedComponent ? (
            <div className="flex items-center justify-center gap-2 text-blue-600">
              <div className="w-2 h-2 bg-blue-500 rounded-full animate-pulse"></div>
              Dragging {draggedComponent.component_type}
            </div>
          ) : (
            'Drag components to the canvas to build your architecture'
          )}
        </div>
      </div>
    </div>
  );
};